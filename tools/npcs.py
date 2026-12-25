"""Find named characters, merchants and their positions in decompiled area scripts.

The game places people in three ways: fixed setpos() calls, one actor duplicated with a switch on
its duplicate number, and tables filled in by a director script."""
import re

NUM = r"-?\d+(?:\.\d+)?(?:e[-+]?\d+)?"
ACTOR = re.compile(r"\nactor ([^\n(]+)\((\d+)\)[^\n]*\n(.*?)(?=\nactor |\Z)", re.S)
FUNC = re.compile(r"\n\tfunction ([^\n(]+)\([^)]*\)\n\t\{(.*?)\n\t\}", re.S)
REWARD = re.compile(r"\b0x(9[01][0-9a-f]{2})\b")


def _int(x):
    return int(float(x)) if "." in x else int(x, 0)


def _num(x):
    return float(int(x, 16)) if x.startswith("0x") else float(x)


def _name(body):
    """(kind, number) for the first name set in a piece of script"""
    m = re.search(r"set(npc|shop)name\((0x[0-9a-f]+|\d+)\)", body)
    return (m[1], _int(m[2])) if m else None


def _cases(func):
    """top level `case N:` blocks of every switch(...) in a function, in order"""
    for sw in re.finditer(r"\n(\t+)switch \(([^\n]+)\)\n\1\{(.*?)\n\1\}", func, re.S):
        tab = sw[1] + "\t"
        for c in re.finditer(r"((?:\n%scase \d+:)+)(.*?)(?=\n%scase |\n%sdefault|\Z)" % (tab, tab, tab), sw[3], re.S):
            for n in re.findall(r"case (\d+):", c[1]):
                yield sw[2].strip(), int(n), c[2]


def find(src):
    arrays = {m[1]: [float(x) for x in m[2].split(",") if x.strip()] for m in re.finditer(r"float\s+(\w+)\[\d+\] = \{([^}]*)\}", src)}
    out = []

    def value(expr):
        expr = expr.strip()
        m = re.fullmatch(r"(\w+)\[(\d+)\]", expr)
        try:
            return arrays[m[1]][int(m[2])] if m else float(expr)
        except (KeyError, IndexError, ValueError):
            return None

    # 3. tables filled by a director
    m = re.search(r"setpos2?\((\w+)\[(\w+)\], (\w+)\[\2\], (\w+)\[\2\]\)", src)
    nm = re.search(r"setnpcname\((\w+)\[(\w+)\]\);.*?setshopname\(\(\1\[\2\] & 0x0fff\)\)", src, re.S)
    if m and nm:
        X, Z, N = m[1], m[4], nm[1]
        first = re.search(r"%s\[(\w+)\] = " % N, src)
        if first:
            idx = first[1]
            for part in re.split(r"\n\t+%s = \(%s \+ 1\);" % (idx, idx), src)[1:]:
                g = lambda a: re.search(r"%s\[%s\] = (0x[0-9a-f]+|%s);" % (a, idx, NUM), part)
                a, x, z = g(N), g(X), g(Z)
                if a and x and z:
                    n = _int(a[1])
                    e = dict(actor="table%d" % len(out), pos=(_num(x[1]), _num(z[1])))
                    e["shop" if n >= 0x1000 else "npc"] = n & 0xFFF
                    if not any(o.get("npc") == e.get("npc") and o.get("shop") == e.get("shop") and abs(o["pos"][0] - e["pos"][0]) < 3 for o in out):
                        out.append(e)

    for am in ACTOR.finditer(src):
        name, kind, body = am.groups()
        if kind != "6" or name.startswith(("treasure_", "PC0")) or "crystal" in name:
            continue
        rewards = sorted({x.upper() for x in REWARD.findall(body)})
        menus = [int(x) for x in re.findall(r"openfullscreenmenu_48d\(2, (\d+)\)", body)]
        if "getduplicateid" in body:
            dv = re.search(r"(\w+) = getduplicateid", body)
            dv = dv[1] if dv else ""
            got = {}
            owner = {}
            for f in FUNC.finditer(body):
                pv = re.search(r"\tsetpos2?\((\w+)\[0\], \w+\[1\], \w+\[2\]\)", f[2])
                for var, n, blk in _cases(f[2]):
                    if var != dv:
                        continue
                    for r in REWARD.findall(blk):
                        owner.setdefault(n, set()).add(r.upper())
                    for s in re.findall(r"openfullscreenmenu_48d\(2, (\d+)\)", blk):
                        got.setdefault(n, {})["menu"] = int(s)
                    if not pv:
                        continue
                    x, z = (re.search(r"%s\[%d\] = (%s);" % (pv[1], k, NUM), blk) for k in (0, 2))
                    e = got.setdefault(n, {})
                    if x and z and "pos" not in e and (float(x[1]) or float(z[1])):
                        e["pos"] = (float(x[1]), float(z[1]))
                    nn = _name(blk)
                    if nn and "name" not in e:
                        e["name"] = nn
            for n, e in sorted(got.items()):
                if "name" not in e and "menu" not in e and n not in owner:
                    continue
                o = dict(actor="%s#%d" % (name, n))
                if "pos" in e:
                    o["pos"] = e["pos"]
                if e.get("name", ("",))[0] == "shop" or "menu" in e:
                    o["shop"] = e["name"][1] if e.get("name", ("",))[0] == "shop" else e["menu"]
                elif "name" in e:
                    o["npc"] = e["name"][1]
                if n in owner:
                    o["rewards"] = sorted(owner[n])
                out.append(o)
            left = set(rewards) - {r for s in owner.values() for r in s}
            if left:
                out.append(dict(actor=name, rewards=sorted(left)))
            continue
        nn = _name(body)
        pos = None
        for p in re.finditer(r"\bsetpos2?\(([^,\n]+), ([^,\n]+), ([^)\n]+)\)", body):
            c = value(p[1]), value(p[3])
            if None not in c and any(c):
                pos = c
                break
        stalls = list(dict.fromkeys(_int(x) for x in re.findall(r"\bsetshopname\((0x[0-9a-f]+|\d+)\)", body)))  # a merchant may only trade at times, or sell something else on each airship route
        if stalls:
            nn = ("shop", stalls[0])
        if not (nn or rewards or (menus and not out)):
            continue
        o = dict(actor=name)
        if pos:
            o["pos"] = pos
        if nn and nn[0] == "shop":
            o["shop"] = nn[1]
        elif nn:
            o["npc"] = nn[1]
        elif menus:
            o["shop"] = menus[0]
        if rewards:
            o["rewards"] = rewards
        out.append(o)
        out += [dict(actor="%s#%d" % (name, k), shop=k, **({"pos": pos} if pos else {})) for k in stalls[1:]]
    return out


def quest_giver(src, quest, value):
    """the actor name (as used by find()) that closes a quest, or None when a hidden director does it"""
    call = "setquestscenarioflag(%d, %d)" % (quest, value)
    for am in ACTOR.finditer(src):
        if call in am[3] and am[2] == "6":
            if "getduplicateid" not in am[3]:
                return am[1]
            dv = re.search(r"(\w+) = getduplicateid", am[3])
            for f in FUNC.finditer(am[3]):
                for var, n, blk in _cases(f[2]):
                    if dv and var == dv[1] and call in blk:
                        return "%s#%d" % (am[1], n)
    return None
