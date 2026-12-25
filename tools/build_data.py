"""Build the tracker's data files from the user's own game + Randomizer files.

  build_data.py <game folder> <randomizer data folder> <area scripts> <randomizer area scripts> <app folder> [HQ Preview Icons folder]

Reads the game archive (never writes to it); writes app/data/game.json, app/data/shapes.json and app/web/img/gear.
"""
import sys, os, re, csv, json, math, struct, subprocess, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import as7
import crystal
import floors
import lines
import npcs
import rules
import handouts
import scripts as area_scripts
import travel

GAME, RANDO, AREAS, RAREAS, APP = sys.argv[1:6]
sys.path.insert(0, APP)
import tim2
from vbf import VBF
import ff12text as t  # shared with the app, so seeds are decoded by the same code
import gamedata as gd
from pictures import helptext  # what the game itself says about an item is not kept: the app reads it from the player's game
HQ = sys.argv[6] if len(sys.argv) > 6 else ""
v = VBF(os.path.join(GAME, "FFXII_TZA.vbf"))
IMG = os.path.join(APP, "web", "img")
os.makedirs(IMG, exist_ok=True)
os.makedirs(os.path.join(APP, "data"), exist_ok=True)
US = "ps2data/image/ff12/test_battle/us/binaryfile/"
WM = "ps2data/image/ff12/myoshiok/us/worldmap/"
warn = []


def rows(name, header=True):
    with open(os.path.join(RANDO, name), encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f)) if header else [r for r in csv.reader(f) if r]


# ---------------------------------------------------------------- names
word = t.pack(v.read(US + "word.bin"))
ACT, EQP, LIC, FOE, LOOT, KEY = word[0], word[1], word[3], word[8], word[11], word[12]
AUG, STATUS, CLASSIFY = word[10], word[5], word[14]
d = v.read("ps2data/image/ff12/us/bin/npcdic.bin")
n = struct.unpack_from("<I", d, 8)[0]
NPC = [t.dec(d[o:d.find(b"\0", o)]) for o in struct.unpack_from("<%dI" % n, d, 12)]
npc_generic = lambda i: NPC[2 * i] if 2 * i < len(NPC) else ""
npc_name = lambda i: NPC[2 * i + 1] if 2 * i + 1 < len(NPC) else ""
pm = v.read("ps2data/image/ff12/us/bin/planmapname.bin")


def place(mid):
    o = struct.unpack_from("<H", pm, 0x10 + 2 * mid)[0]
    return t.dec(pm[o:pm.find(b"\0", o)]).strip() if o else ""


ids = {int(a, 16): b for a, b in rows("mapAreas.csv", False)}
ids[0x26A] = "mrm_g01"  # where Zeromus waits; missing in that list
code2id = {b: a for a, b in ids.items()}
regnames = t.st2e(v.read(US + "menu_mapname.bin"))
items_csv = rows("items.csv")
RNAME = {r["ID"].upper(): r["Name"] for r in items_csv}


def content_name(c):
    k = "%04X" % c
    if k in RNAME:
        return RNAME[k]
    hi, lo = c & 0xF000, c & 0xFFF
    src = {0x1000: EQP, 0x2000: LOOT, 0x8000: KEY}.get(hi)
    return src[lo] if src and lo < len(src) else ""


# ---------------------------------------------------------------- battle pack
bp = v.read(US + "battle_pack.bin")
bo = struct.unpack_from("<72I", bp, 4)


def st2e_records(d):
    n, sz, hd = struct.unpack_from("<III", d, 4)
    return [d[hd + k * sz:hd + (k + 1) * sz] for k in range(n)], d[hd + n * sz:]


def sec(i):
    return bp[bo[i]:bo[i + 1]]


AUGS = {int(r["ID"]): dict(name=r["Name"], text=re.sub(r" by \$n\$%?", "", r["Description"]).replace("UNUSED", "")) for r in rows("augments.csv") if r["ID"].isdigit() and r["Name"]}
equip = gd.parse_equipment(sec(13), STATUS, {k: x["name"] for k, x in AUGS.items()})
prizes = gd.parse_rewards(sec(37))
with open(os.path.join(RANDO, "ps2data/image/ff12/test_battle/us/binaryfile/battle_pack.bin.dir/section_037.bin"), "rb") as h:
    for k, r in gd.parse_rewards(h.read()).items():
        keep = [x for x in r["items"] if not ("80E1" <= x[0] <= "80FF" or x[0] == "C01F")]  # passes and boards only exist in the Randomizer
        if keep and not prizes.get(k, {}).get("items"):
            prizes[k] = dict(gil=prizes.get(k, {}).get("gil", 0), items=keep)
shops = gd.parse_shops(sec(39))

help_v = {**t.st2e(v.read(US + "listhelp_eventitem.bin")), **t.st2e(v.read(US + "listhelp_daijinamono.bin"))}
rb = os.path.join(RANDO, "ps2data/image/ff12/test_battle/us/binaryfile/")
help_r = {}
for f in ("listhelp_eventitem.bin", "listhelp_daijinamono.bin"):
    with open(rb + f, "rb") as h:
        help_r.update(t.st2e(h.read()))


# ---------------------------------------------------------------- licences and jobs
licenses = gd.parse_licenses(sec(12), LIC)
for i, job in enumerate(gd.JOBS):
    for x in gd.parse_board(v.read(US.replace("/us/", "/in/") + "board_%d.bin" % (i + 1))):
        if x < len(licenses):
            licenses[x].setdefault("jobs", []).append(job)
boards = [sorted([i, x] for x, i in gd.parse_board(v.read(US.replace("/us/", "/in/") + "board_%d.bin" % (n + 1))).items() if x < len(licenses)) for n in range(12)]
lic_id, act = {}, {}  # licence by content; number of a magick or technick by name
for i, l in enumerate(licenses):
    for x in l["contents"]:
        if x >= 0x1000 or l["kind"] in gd.ACTIONS:
            lic_id[x] = i
        if x < len(ACT) and l["kind"] in gd.ACTIONS:
            act.setdefault(ACT[x], x)

# what key items are for where the Randomizer's own texts say nothing (or only part of it)
USES = {
    "2112": "Lets you go to Tsenoble and the Draklor Laboratory in Archades, without collecting Pinewood Chops.",
    "2113": "Three of them let you go to Tsenoble and the Draklor Laboratory in Archades. All 28 can be traded for the Sandalwood Chop's reward.",
    "2116": "Open the way through the Pharos: 3 for the First Ascent, then below it 5 for the Penumbra, 7 for the Umbra and 9 for the Abyssal.",
    "2118": "Also switches off the alarms on the Leviathan.",
    "807B": "Starts the search for the cockatrices that ran away.",
    "807C": "The village elder in the dry Giza Plains wants to see it as well.",
    "807E": "Opens a gate in the Lhusu Mines, on the way to the Antlion and to Site 11.",
    "807F": "Opens the way deeper into the Lhusu Mines, to Gilgamesh.",
    "80AD": "Shurry in Jahara needs it, during the search for the cockatrices that ran away.",
}
items = {}
for r in items_csv:
    c = r["ID"].upper()
    if not re.fullmatch("[0-9A-F]{4}", c):
        continue
    ci = int(c, 16)
    it = dict(id=c, name=r["Name"], cat=r["Category"], rank=int(r["Rank"] or 0))
    if r["Traits"]:
        it["traits"] = r["Traits"]
    h1, h2 = helptext(ci, help_v), helptext(ci, help_r)
    if h2 and h2 != h1:
        it["hint"] = re.sub(r"(\s*This is used to expand the text width\.)+", "", h2)
    if c in USES:
        it["hint"] = " ".join(x if x[-1] == "." else x + "." for x in (it.get("hint"), USES[c]) if x)
    if it.get("hint", h1) == h1:
        it.pop("hint", None)
    if 0x1000 <= ci < 0x2000 and ci - 0x1000 in equip:
        it["stats"] = equip[ci - 0x1000]
        it["icon"] = gd.st2e(sec(13))[0][ci - 0x1000][4]
    if r["Category"] == "Ability" and r["Name"] in act:
        it["act"] = act[r["Name"]]
    l = lic_id.get(it.get("act", ci if ci >= 0x1000 else None))
    if l is not None:
        it["license"] = l
    items[c] = it
items["1000"] = dict(id="1000", name="Unarmed", cat="Weapon", rank=0, stats=equip[0], icon=65)  # bare hands are a weapon like any other, and a randomizer may make them strong
# maps and candles: the Randomizer puts them into treasures, but does not list them
for ci in range(0x8000, 0x8030):
    c, name = "%04X" % ci, KEY[ci - 0x8000]
    if c not in items and name and name != "Reserve":
        items[c] = dict(id=c, name=name if "Candle" in name else "Map of " + name, cat="Map", rank=0)
# what the moogles tell is a key item each; the app shows the texts instead
HINTS = sorted(c for c, i in items.items() if i["name"].startswith("Hint Message"))
assert HINTS == ["%04X" % (0x8100 + i) for i in range(len(HINTS))]
for c in HINTS:
    del items[c]
# gambits: section 7 links the number a shop sells to a name and a price
for r in gd.st2e(sec(7))[0]:
    num, price = struct.unpack_from("<2H", r, 4)
    name = word[6][struct.unpack_from("<H", r, 20)[0] - 0x3000]
    if name.startswith(("Foe:", "Ally:", "Self")):
        c = "%04X" % (0x6000 + num - 0x3E80)
        items[c] = dict(id=c, name=name, cat="Gambit", rank=0, price=price)
# what the shops ask for items, magicks and technicks; for gear it stands with its stats, and everything else has no price that matters
for n, first, at in ((18, 0, 10), (29, 0x3000, 0), (30, 0x4000, 0), (32, 0x2000, 0)):
    for k, r in enumerate(gd.st2e(sec(n))[0]):
        c, price = "%04X" % (first + k), struct.unpack_from("<H", r, at)[0]
        if c in items and price and items[c]["cat"] in ("Item", "Ability"):
            items[c]["price"] = price
        if c in items and items[c]["cat"] == "Loot":
            items[c]["sell"] = price // 2  # a shop pays half of what a thing is worth
no_lic = [i["name"] for i in items.values() if "stats" in i and "license" not in i]

# ---------------------------------------------------------------- area scripts
places, logic = rules.read(rows)
rewards = {r["ID"].upper(): r for r in rows("rewards.csv")}
treas = {}  # area -> its rows; the treasures of one area can be on two sides of an obstacle
for r in rows("treasures.csv"):
    treas.setdefault(r["ID"], []).append(dict(r, req=rules.at(r["Area"], r["Requirements"])))
tcount = {a: (int(o), int(c)) for a, o, c in rows("treasureAddresses.csv", False)}
NUM = r"-?\d+(?:\.\d+)?(?:e-?\d+)?"


def load(root, a):
    p = os.path.join(root, a, "s.c")
    if not os.path.exists(p):
        return None
    with open(p, encoding="utf-8", errors="replace") as f:
        return f.read()


def script_data(root, a):
    with open(os.path.join(root, a, a + ".ebp_unc", "section_000.bin"), "rb") as f:
        return f.read()


def positions(root, a):
    p = os.path.join(root, a, a + ".ebp_unc", "section_016.bin")
    if not os.path.exists(p):
        return []
    with open(p, "rb") as f:
        d = f.read()
    out = []
    for i in range((len(d) - 16) // 48):
        rx, sx, sz, sy, x, y, z, _ = struct.unpack_from("<8f", d, 16 + i * 48)
        out.append((x, z, sx, sz))
    return out


ARD = {}


def ard(zone):
    """enemies defined for a zone: name, drops, steals"""
    if zone in ARD:
        return ARD[zone]
    ARD[zone] = []
    p = os.path.join(AREAS, "_ard", zone + ".ard")
    if os.path.exists(p):
        with open(p, "rb") as f:
            d = f.read()
        for r in gd.parse_foes(d):
            nm = int(r["id"], 16) - 0x4000
            ARD[zone].append(dict(r, name=FOE[nm] if 0 <= nm < len(FOE) else ""))
    return ARD[zone]


def rpos(x, z):
    return [round(float(x), 1), round(float(z), 1)]


FRIENDS = {"", "No name", "Basch", "Larsa", "Monid", "Dalmascan Soldier", "Rabanastre Watch", "Garif Hunter", "Garif Warrior", "Bangaa", "Seeq"}  # they fight on your side, or only stand around
reward_at = {}


HUNT_DONE = [70, 70, 90, 100, 90, 100, 100, 100, 100, 100, 100, 100, 90, 100, 100, 90, 50, 50, 100, 150, 150, 150, 150, 50, 50, 90, 90, 90,
             100, 100, 90, 150, 100, 90, 100, 100, 90, 110, 50, 130, 100, 150, 100, 100, 100]
HUNT_ID = ["%04X" % x for x in range(0x9003, 0x902F)] + ["9122"]
hunt_at = {}


STATES = {}  # what enemies are immune to, start with and can do -> its number: many share the same


def state(d, src):
    """the status effects and traits a script gives an enemy"""
    s, q = re.search(r"btlAtelSetStatus\(0x03([0-9a-f]{6})\)", src), re.search(r"btlAtelSetAbility\((0x[0-9a-f]+|-?\d+), (0x[0-9a-f]+|-?\d+)\)", src)
    traits = [k + 31 - i for k, x in ((0, q[1]), (32, q[2])) for i in range(32) if int(x, 0) >> i & 1] if q else []
    e = (*(gd.parse_states(d, int(s[1], 16)) if s else (0, 0, 0)), *sorted(traits))
    return STATES.setdefault(e, len(STATES) + 1) if any(e) else 0


def scan(a):
    zone = a[:5]
    s = load(AREAS, a)
    rs = load(RAREAS, a)
    out = dict(exits=[], npcs=[], foes=[], chests=[], leads=[], arrive={})
    if not s:
        return out
    for m in re.finditer(r"actor (__MJ_CTRL\d+)\(0\)(.*?)(?=\nactor |\Z)", s, re.S):
        g = re.search(r"setmapjumpgroup\((\d+)\)", m[2])
        js = re.findall(r"mapjump\((0x[0-9a-f]+|\d+), (\d+), \d\)", m[2])
        if g and js:
            dst = sorted({int(j[0], 0) for j in js})
            p = re.search(r"mjPos mapJumpPos%s = \{\s*(%s), (%s), (%s)" % (g[1], NUM, NUM, NUM), s)
            e = dict(to=[x for x in dst if x in ids], jump=sorted({(int(j[0], 0), int(j[1])) for j in js if int(j[0], 0) in ids}))
            if p and (float(p[1]) or float(p[3])):
                e["pos"] = rpos(p[1], p[3])
            out["exits"].append(e)

    def people(src):
        for o in npcs.find(src):
            e = dict(actor=o["actor"])
            if "shop" in o and o["shop"] < len(shops):
                e["shop"], e["name"], e["generic"] = o["shop"], npc_name(shops[o["shop"]]["npc"]), "Merchant"
            elif "npc" in o:
                e["name"], e["generic"] = npc_name(o["npc"]), npc_generic(o["npc"])
            if "pos" in o:
                e["pos"] = rpos(*o["pos"])
            rw = [x for x in o.get("rewards", []) if x in rewards]
            if rw:
                e["rewards"] = rw
            if len(e) > 1:
                yield e

    seen = {}
    for e in people(s):
        seen[e["actor"]] = e
        out["npcs"].append(e)
    if rs:
        for e in people(rs):
            o = seen.get(e["actor"])
            if o is None:
                if e.get("rewards"):
                    e["randoOnly"] = True
                    out["npcs"].append(e)
            else:
                new = [x for x in e.get("rewards", []) if x not in o.get("rewards", [])]
                if new:
                    o["rewards"] = o.get("rewards", []) + new
    for e in out["npcs"]:
        for r in e.get("rewards", []):
            reward_at.setdefault(r, []).append((a, e))
    # reward ids that appear outside a named character (quest directors, bosses...)
    for src in (s, rs):
        for x in set(re.findall(r"\b0x(9[01][0-9a-f]{2})\b", src or "")):
            x = x.upper()
            if x in rewards and not any(q[0] == a for q in reward_at.get(x, [])):
                reward_at.setdefault(x, []).append((a, None))

    pos = positions(AREAS, a)
    d = script_data(AREAS, a)
    foes = ard(zone)
    has = {}  # unit -> its status effects and traits
    for m in re.finditer(r"\nactor ([^\n(]+)\(\d+\)(.*?)(?=\nactor |\Z)", s, re.S):
        if "btlAtelSetUnit(" not in m[2]:
            continue
        special = not m[1].startswith("monster_")  # bosses, hunt marks and rare game have actors of their own
        first = s.count("btlAtelSetUnit(", 0, m.start())  # units are counted through the whole script; the app finds the level of a modded one by this number
        groups = []  # places: a table of contents (how many groups, then where each one starts and the last one ends), then their numbers; 255 is no place
        ref = re.search(r"btlAtelSetPoint2?\((0x[0-9a-f]+)", m[2])
        if ref:
            b = gd.constants_base(d) + (int(ref[1], 16) & 0xFFFFFF)
            w = struct.unpack_from("<400H", d.ljust(b + 800, b"\0"), b)
            groups = [[[round(q, 1) for q in pos[i][:2]] for i in w[x:y] if i < len(pos) and (pos[i][0] or pos[i][1])] for x, y in zip(w[1:w[0] + 1], w[2:w[0] + 2])]
        entries = [tuple(map(int, x)) for x in re.findall(r"fn_entry entry(\d+)\(\).*?btlAtelSetUnit\((\d+)\).*?btlAtelSetLevel\((\d+), (\d+)", m[2], re.S)]
        minds = [state(d, x) for x in re.findall(r"btlAtelSetUnit\(\d+\).*?btlAtelSetUnitFinish", m[2], re.S)]
        units = {}
        for i, (n, *key) in enumerate(entries):
            at = groups[n] if n < len(groups) else []
            if not n and not at and len(groups) > 1 and all(e[0] != 1 for e in entries):  # the first one often uses the second group
                at = groups[1]
            if tuple(key) not in units and i < len(minds):
                has[first + i] = minds[i]
            unit = units.setdefault(tuple(key), (first + i, []))
            unit[1].extend(p for p in at if p not in unit[1])
        if special and not any(l for _, l in units.values()):
            p = re.search(r"\bsetpos\((%s), %s, (%s)\)" % (NUM, NUM, NUM), m[2])
            if p and (float(p[1]) or float(p[2])):
                for _, l in units.values():
                    l.append(rpos(p[1], p[2]))
        us = [dict(name=foes[u]["name"], u=u, lv=l, k=k, spots=at, **({"r": r} if r else {}), **({"s": has[k]} if has.get(k) else {})) for (u, l, r), (k, at) in sorted(units.items()) if u < len(foes) and foes[u]["name"] not in FRIENDS]
        own = [u for u in us if u["spots"]]
        for u in us:
            if own and not u["spots"]:  # the script picks a place of the others and sometimes puts this one there instead: rare game mostly
                u.update(swap=1, spots=[list(p) for p in dict.fromkeys(tuple(p) for x in own for p in x["spots"])])
        if us:
            out["foes"].append(dict(units=us, **({"special": 1} if special else {})))
    if out["foes"]:
        out["spawns"] = s.count("btlAtelSetUnit(")
    listed = {}
    if a in tcount and a in treas:
        o = tcount[a][0]
        listed = {o + 24 * (int(r["StartIndex"]) + i): r["req"] for r in treas[a] for i in range(int(r["Count"]))}
        if len(set(listed.values())) > 1:
            out["chestReq"] = listed
    for o in sorted(listed or {int(x, 16) & 0xFFFFFF for x in re.findall(r"setuptreasure\((0x[0-9a-f]+)\)", s)}):
        c = gd.parse_chest(d, o)
        if c and any(c["pos"]):
            c["off"] = o
            out["chests"].append(c)
    # every way out, with the arrival point on the other side
    out["leads"] = sorted({(int(m[0], 0), int(m[1])) for m in re.findall(r"mapjump\((0x[0-9a-f]+|\d+), (\d+), \d\)", s)})
    first = re.search(r"mjPosArr1 mapJumpPositions1.*?\n\};", s, re.S)  # a second list has the points one walks to while the picture fades
    out["arrive"] = {int(m[0]): rpos(m[1], m[2]) for m in re.findall(r"mjPos mapJumpPos(\d+) = \{\s*(%s), %s, (%s)" % (NUM, NUM, NUM), first[0] if first else "")}
    for q, val in re.findall(r"setquestscenarioflag\((\d+), (\d+)\)", s):
        q = int(q) - 128
        if 0 <= q < len(HUNT_DONE) and int(val) == HUNT_DONE[q]:
            hunt_at.setdefault(q, []).append((a, npcs.quest_giver(s, q + 128, HUNT_DONE[q])))
    return out


# ---------------------------------------------------------------- maps
raw = open(os.path.join(APP, "data", "rooms.tmp"), "wb")  # tools/trace.ps1 turns these pictures into outlines
loc = v.read(WM + "menumap_location.bin")
lo = [o for o in struct.unpack_from("<49H", loc, 10) if o]
regions, rooms, twins = [], {}, {}  # twins: rooms that exist twice, once for the story and once for later. Both have the same drawing: {area: area with the drawing}
for k, o in enumerate(lo):
    d = v.read(WM + "menumap_sub%02d.bin" % k)
    tb = struct.unpack_from("<H", d, 10)[0]
    n, ido = struct.unpack_from("<HH", d, tb)
    offs = struct.unpack_from("<%dI" % (2 * n), d, tb + 4)
    mids = struct.unpack_from("<%dI" % n, d, tb + ido)
    layers = collections.defaultdict(list)
    for i, m in enumerate(mids):
        mid, floor = m & 0xFFFF, m >> 16
        if mid not in ids:
            continue
        x0, z0, w, h = struct.unpack_from("<4f", d, tb + offs[n + i] + 16)
        p = tb + offs[i] + 16
        img_size, hdr = struct.unpack_from("<IH", d, p + 8)
        iw, ih = struct.unpack_from("<HH", d, p + 20)
        px = d[p + hdr:p + hdr + img_size]
        cw, ch = min(iw, int(w * 4 + 0.99)), min(ih, int(h * 4 + 0.99))
        fn = "%s_%d" % (ids[mid], floor)
        raw.write(struct.pack("<3H", len(fn), cw, ch) + fn.encode() + b"".join(px[y * iw:y * iw + cw] for y in range(ch)))
        layers[mid].append(dict(shape=fn, x0=round(x0, 2), z0=round(z0, 2), w=round(cw / 4, 2), h=round(ch / 4, 2), floor=floor))
    n1, n2, n3, n4 = loc[o:o + 4]
    p, reg = o + 4, dict(id=k, rooms=[], links=[], gates=[])
    for i in range(n1):
        x, y = struct.unpack_from("<hh", loc, p)
        mid = struct.unpack_from("<H", loc, p + 12)[0]
        p += 24
        if mid in layers and ids[mid] in rooms:
            warn.append("%s listed twice, at %s and %s" % (ids[mid], (rooms[ids[mid]]["region"], rooms[ids[mid]]["x"], rooms[ids[mid]]["y"]), (k, x, y)))
        elif mid in layers:
            reg["rooms"].append(ids[mid])
            rooms[ids[mid]] = dict(mid=mid, region=k, x=x, y=y, layers=sorted(layers[mid], key=lambda q: q["floor"]))
        else:
            warn.append("region %d: no image for %s" % (k, ids.get(mid, hex(mid))))
    for i in range(n2):
        x, y = struct.unpack_from("<hh", loc, p)
        nm, to, tr = struct.unpack_from("<IBB", loc, p + 12)
        reg["gates"].append(dict(x=x, y=y, label=regnames.get(nm, ""), room=to, region=tr))
        p += 24
    for i in range(n3):
        a, b, x1, y1, _q, _r, x2, y2 = struct.unpack_from("<HHhhhhhh", loc, p)
        p += 20
        if a in ids and b in ids and ids[a] in reg["rooms"] and ids[b] in reg["rooms"] and a != b:
            reg["links"].append([ids[a], ids[b], x1, y1, x2, y2])
    for i in range(n4):
        a, b = (ids.get(m) for m in struct.unpack_from("<HH", loc, p + 8 + 4 * i))
        if a and b and a != b and k != 40:  # the Great Crystal is drawn from its doors, see crystal.py
            twins[b] = a
    regions.append(reg)

# every area that exists in the game gets scanned, mapped or not
raw.close()
tracer = subprocess.Popen(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", os.path.join(os.path.dirname(os.path.abspath(__file__)), "trace.ps1"),
                           "-Src", raw.name, "-Dst", os.path.join(APP, "data", "shapes.json")])  # works alongside the rest
areas = {}
for mid, a in sorted(ids.items()):
    if a[:3] == "tri":  # Trial Mode is not part of the adventure
        continue
    nm = place(mid)
    r = scan(a)
    if a == "mrm_g01":
        nm = nm or "Throne of Veiled Gods"
    if not (nm or a in rooms or a in treas or r["npcs"] or r["chests"]):
        continue
    e = dict(mid=mid, name=nm, **r)
    if a in treas:
        e["group"], e["name"] = places[rules.SAME.get(treas[a][0]["Area"], treas[a][0]["Area"])]["short"], treas[a][0]["Subarea"]
        e["place"] = sorted({rules.SAME.get(r["Area"], r["Area"]) for r in treas[a]})
        e["req"] = rules.text(rules.simple(("OR", [rules.parse(r["req"]) if r["req"] else ("AND", []) for r in treas[a]])))
    if a in rooms:
        e.update({k: rooms[a][k] for k in ("region", "x", "y", "layers")})
    areas[a] = e

# region names
NAMES = {0: "Rabanastre", 8: "Nalbina Fortress", 9: "Nalbina Fortress (Siege)", 13: "Giza Plains (Dry)", 47: "Giza Plains (Rains)", 22: "Royal Palace of Rabanastre",
         26: "Bhujerba", 40: "Great Crystal", 42: "Pharos: First Ascent", 43: "Pharos: Second Ascent", 44: "Pharos: Third Ascent", 45: "Pharos: Subterra", 19: "The Feywood", 39: "Giruvegan", 7: "Garamsythe Waterway"}
for reg in regions:
    c = collections.Counter(areas[a]["group"] for a in reg["rooms"] if areas.get(a, {}).get("group"))
    reg["name"] = NAMES.get(reg["id"]) or (c.most_common(1)[0][0] if c else "?")
# interiors and other places without an in-game map: remember the doors that lead to them
for a, e in areas.items():
    for x in e["exits"]:
        x["to"] = [ids[m] for m in x["to"]]


def straighten():
    """The scripts number their exits, but not always like the points where one arrives. An exit is where one comes out when walking the other way:
    each exit gets the arrival point of its own neighbour; of several, the one closest to the neighbour's side on the game's own map."""
    there = lambda a, p: (areas[a]["region"], areas[a]["x"] + p[0] - areas[a]["layers"][0]["x0"], areas[a]["y"] + p[1] - areas[a]["layers"][0]["z0"]) if "region" in areas[a] and areas[a].get("layers") else None

    def gap(a, p, b, q):
        s, t = there(a, p), there(b, q)
        return math.hypot(s[1] - t[1], s[2] - t[2]) if s and t and s[0] == t[0] else 0
    come = {}  # (from, to) -> where one arrives
    for b, e in areas.items():
        for x in e["exits"]:
            for mid, n in x["jump"]:
                p = areas.get(ids[mid], {}).get("arrive", {}).get(n)
                if p and any(p) and p not in come.setdefault((b, ids[mid]), []):
                    come[b, ids[mid]].append(p)
    moved = []
    for a, e in areas.items():
        taken = [x["pos"] for x in e["exits"] if x.get("pos") and any(x["pos"] in come.get((b, a), []) for b in x["to"])]
        for x in e["exits"]:
            here = [p for b in x["to"] for p in come.get((b, a), [])]
            if here and x.get("pos") not in here:
                left = [p for p in here if p not in taken] or here
                far = lambda p: min((gap(a, p, b, q) for b in x["to"] for q in come.get((a, b), [])), default=0)
                p = min(left, key=far)
                taken.append(p)
                moved.append((a, x.get("pos"), p, x["to"]))
                x["pos"] = p
    return moved


moved_exits = straighten()
for e in areas.values():
    for x in e["exits"]:
        x.pop("jump")
for a, e in areas.items():
    if "region" not in e:
        for mid, entry in e["leads"]:
            b = ids.get(mid)
            if b in areas and "region" in areas[b] and entry in areas[b]["arrive"] and [b, areas[b]["arrive"][entry]] not in e.get("doors", []):
                e.setdefault("doors", []).append([b, areas[b]["arrive"][entry]])

# the Great Crystal: 73 rooms that the game shows on no map
crystal_shapes = {}
CRYSTAL = crystal.build(AREAS, ids, areas, regions[40], crystal_shapes)

# areas without treasure: the Randomizer does not list them, so they belong where their surroundings belong
WHERE = {"rbn_a14": "Clan Hall", "dst_b02": "Dalmasca Estersand North", "rui_a05": "Sochen Cave Palace N", "rui_b03": "Sochen Cave Palace Middle", "mnt_c01": "Mosphoran Highwaste Upper", "gol_a03": "Golmore Jungle S", "ztc_d01": "Zertinan Caverns Center",
         "hne_c03": "Henne Mines Deep", "hne_e01": "Henne Mines Deep", "hne_b01": "Henne Mines", "gil_a01": "Giruvegan", "gil_a02": "Giruvegan", "gil_d01": "Giruvegan End", **{a: "Great Crystal Deep" if a[4] in crystal.LOWER_PART else "Great Crystal" for a in CRYSTAL},
         "enw_c01": "Nam-Yensa Sandsea Belito"}
ZONES = dict(rbn="Rabanastre", slm="Lowtown", dst="Dalmasca Estersand", nac="Nalbina Fortress", byu="Bhujerba", alc="Archades", ald="Old Archades", bfh="Balfonheim", grm="Garamsythe Waterway", hne="Henne Mines", asp="Skyferry", rsn="Dreadnought Leviathan",
             dgl="Pharos of Ridorana", rbl="Pharos of Ridorana", bhm="Bahamut", dor="Draklor Laboratory", gil="Giruvegan", mnt="Mosphoran Highwaste")
near = collections.defaultdict(collections.Counter)
for a, e in areas.items():
    if "group" in e:
        near[a[:5]][e["place"][0]] += 1
        near[a[:3]][e["place"][0]] += 1
        near[e.get("region")][e["place"][0]] += 1
near.pop(None, None)
for a, e in areas.items():
    if "place" not in e and a[:3] not in ("naf", "tri"):
        r = e.get("region", areas[e["doors"][0][0]].get("region") if e.get("doors") else None)
        zone = regions[r]["name"].split(" (")[0].split(":")[0] if r is not None else ""
        p = WHERE.get(a) or ZONES.get(a[:3]) or (zone if zone in places else None) or next((near[k].most_common(1)[0][0] for k in (r, a[:5], a[:3]) if near.get(k)), None)
        if p is None:
            warn.append("area without a place: %s %s" % (a, e["name"]))
        else:
            e["place"], e["req"] = [p], rules.at(p, "")

SHAPES = os.path.join(APP, "data", "shapes.json")
if tracer.wait():
    sys.exit("tracing the maps failed")
with open(SHAPES, encoding="utf-8") as f:
    shapes = json.load(f)

# places the game has no map for, but that hold treasure: they get their real floor, or the map of the same room with other water in it, next to their region
def ground(name, files={}):
    if not files:
        files.update((m[1], f) for f in v.files for m in [re.search(r"map_ctrl/.*/(\w+)/bin/\1\.mpk$", f)] if m)
    return v.read(files[name])


def real_floor(a):
    x0, z0, w, h, shapes[a + "_floor"] = floors.floor(ground, a)
    return dict(traced=True, layers=[dict(shape=a + "_floor", x0=round(x0, 2), z0=round(z0, 2), w=round(w, 1), h=round(h, 1), floor=0)])


EXTRA = dict(grm=7, dor=41, rbl=44, bhm=46)
extra = collections.defaultdict(list)
for a, e in sorted(areas.items()):
    if "region" in e or not e["chests"] or a[:3] == "tri" or a not in treas:
        continue
    k = EXTRA.get(a[:3])
    if k is None:
        warn.append("treasure area left without a box: %s %s" % (a, e["name"]))
        continue
    extra[k].append(a)
for k, L in extra.items():
    inreg = [areas[a] for a in regions[k]["rooms"]]
    left, top = min(e["x"] for e in inreg), min(e["y"] for e in inreg)
    right, low = max(e["x"] + e["layers"][0]["w"] for e in inreg), max(e["y"] + max(l["h"] for l in e["layers"]) for e in inreg)
    found, size = {}, {}
    for a in L:
        e = areas[a]
        pts = [c["pos"] for c in e["chests"]] + [n["pos"] for n in e["npcs"] if "pos" in n] + [s for f in e["foes"] for u in f["units"] for s in u["spots"]] + [p["pos"] for p in e["exits"] if "pos" in p]
        x0, x1 = min(p[0] for p in pts) - 8, max(p[0] for p in pts) + 8
        z0, z1 = min(p[1] for p in pts) - 8, max(p[1] for p in pts) + 8
        own = real_floor(a) if a in floors.AREAS else dict(layers=[dict(l) for l in areas[floors.SAME[a]]["layers"]]) if a in floors.SAME else None
        w, h = (max(m, *(l[s] for l in own["layers"])) for m, s in ((40, "w"), (30, "h"))) if own else (max(40, x1 - x0), max(30, z1 - z0))
        size[a] = w, h
        found[a] = own or dict(nomap=True, layers=[dict(img=None, x0=round(x0, 1), z0=round(z0, 1), w=round(w, 1), h=round(h, 1), floor=0)])

    def beside(across):
        """in rows below the region, or in columns to the right of it -> ({area: (x, y)}, how big the whole region can be shown then)"""
        out, x, y, thick = {}, right + 80 if across else left, top if across else low + 70, 0
        for a in L:
            w, h = size[a]
            if across and y > top and y + h > max(low, top + 300):
                x, y, thick = x + thick + 60, top, 0
            elif not across and x > left and x + w > max(right, left + 500):
                x, y, thick = left, y + thick + 40, 0
            out[a] = x, y
            x, y, thick = (x, y + h + 50, max(thick, w)) if across else (x + w + 40, y, max(thick, h))
        return out, min(1.25 / (max(right, *(out[a][0] + size[a][0] for a in L)) - left), 1 / (max(low, *(out[a][1] + size[a][1] for a in L)) - top))
    below, right_of_it = beside(False), beside(True)
    at = (right_of_it if right_of_it[1] > below[1] * 1.25 else below)[0]
    for a in L:
        areas[a].update(region=k, x=round(at[a][0]), y=round(at[a][1]), **found[a])
        regions[k]["rooms"].append(a)
for a in regions[46]["rooms"]:  # Bahamut is one round building: all of it at its real place, only the Central Lift stands next to it, because it is above the Catwalk
    areas[a].update(real_floor(a))
    l = areas[a]["layers"][0]
    areas[a]["x"], areas[a]["y"] = l["x0"] + (220 if a == "bhm_b01" else 0), l["z0"]
for reg in regions:
    if reg["id"] != 40:
        (lines.tidy if reg["id"] == 46 else lines.straight)(reg, areas, shapes)
arrive = {a: e.pop("arrive") for a, e in areas.items()}
for e in areas.values():
    e["name"] = e["name"] and e["name"].replace(" - south", " - South")  # the only one the game writes small
    e.pop("leads")

for q, at in hunt_at.items():
    for a, actor in at:
        n = next((n for n in areas.get(a, {}).get("npcs", []) if n["actor"] == actor), None)
        reward_at.setdefault(HUNT_ID[q], []).append((a, n))
        if n is not None and HUNT_ID[q] not in n.setdefault("rewards", []):
            n["rewards"].append(HUNT_ID[q])

# ---------------------------------------------------------------- one big map: every region at its place in Ivalice
SCALE = 6  # world map pixels -> map units
# the middle of every region: its pin on the game's world map, with room for the regions around it. Written down, because players know their way around by now
HOME = {
    0: (5065, 4760), 1: (6880, 1945), 2: (5340, 3315), 3: (5395, 1015), 4: (4370, 1940), 5: (3290, 4000), 6: (2140, 4380), 7: (4535, 3560),
    8: (6060, 3060), 9: (6390, 2930), 10: (6700, 3310), 11: (5630, 5505), 12: (2065, 3645), 13: (5605, 4815), 14: (5505, 4245), 15: (4350, 4445),
    16: (3515, 4940), 17: (4195, 6045), 18: (5375, 6210), 19: (5535, 7225), 20: (6430, 5990), 21: (6205, 4115), 22: (5075, 4220), 23: (7450, 810),
    24: (7915, 1220), 25: (5890, 2030), 26: (9280, 4680), 27: (9400, 3920), 28: (5070, 2050), 29: (8005, 7055), 30: (7375, 6770), 31: (8040, 1750),
    32: (8135, 3335), 33: (8870, 1295), 34: (11680, 5025), 35: (9665, 2200), 36: (10030, 3155), 37: (6520, 6565), 38: (8810, 6070), 39: (4190, 6565),
    40: (3745, 7675), 41: (8040, 585), 42: (11290, 5980), 43: (12275, 5780), 44: (12640, 5780), 45: (11880, 6260), 46: (3880, 5685), 47: (4955, 5440),
}
boxes = []
for reg in regions:
    es = [areas[a] for a in reg["rooms"]]
    x0, y0 = min(e["x"] for e in es), min(e["y"] for e in es)
    x1 = max(e["x"] + max(l["w"] for l in e["layers"]) for e in es)
    y1 = max(e["y"] + max(l["h"] for l in e["layers"]) for e in es)
    cx, cy = HOME[reg["id"]]
    boxes.append(dict(x=cx, y=cy, ax=cx, ay=cy, w=x1 - x0 + 150, h=y1 - y0 + 190, x0=x0, y0=y0, x1=x1, y1=y1))
for step in range(4000):  # push overlapping regions apart, let the others drift home
    moved = False
    for b in boxes:
        b["x"] += (b["ax"] - b["x"]) * 0.01
        b["y"] += (b["ay"] - b["y"]) * 0.01
    for i, a in enumerate(boxes):
        for b in boxes[i + 1:]:
            ox = (a["w"] + b["w"]) / 2 - abs(a["x"] - b["x"])
            oy = (a["h"] + b["h"]) / 2 - abs(a["y"] - b["y"])
            if ox > 0 and oy > 0:
                k = "x" if ox < oy else "y"
                s_ = (min(ox, oy) / 2 + 0.5) * (1 if a[k] >= b[k] else -1)
                a[k] += s_
                b[k] -= s_
                moved = True
overlaps = sum(1 for i, a in enumerate(boxes) for b in boxes[i + 1:] if abs(a["x"] - b["x"]) < (a["w"] + b["w"]) / 2 - 60 and abs(a["y"] - b["y"]) < (a["h"] + b["h"]) / 2 - 60)
for reg, b in zip(regions, boxes):
    reg["ox"], reg["oy"] = round(b["x"] - (b["x0"] + b["x1"]) / 2), round(b["y"] - (b["y0"] + b["y1"]) / 2)
    reg["box"] = [b["x0"], b["y0"], round(b["x1"] - b["x0"]), round(b["y1"] - b["y0"])]
    for a in reg["rooms"]:
        areas[a]["x"] += reg["ox"]
        areas[a]["y"] += reg["oy"]
    for g in reg["gates"]:
        g["x"], g["y"] = g["x"] + reg["ox"], g["y"] + reg["oy"]
    move = lambda p: [round(q + reg["oy" if i % 2 else "ox"], 1) for i, q in enumerate(p)]
    reg["links"] = [[a, b_, *move(p)] for a, b_, *p in reg["links"]]
    for q in ("ways", "bars"):
        if q in reg:
            reg[q] = [move(p) for p in reg[q]]
    if "labels" in reg:
        reg["labels"] = [[t, *move(p)] for t, *p in reg["labels"]]
    reg["box"][0] += reg["ox"]
    reg["box"][1] += reg["oy"]
    del reg["ox"], reg["oy"]
roads = []


def edge(reg, x, y):
    """the closest point on one of a region's rooms"""
    best = None
    for a in reg["rooms"]:
        e = areas[a]
        if e.get("nomap"):
            continue
        qx, qy = min(max(x, e["x"]), e["x"] + e["layers"][0]["w"]), min(max(y, e["y"]), e["y"] + e["layers"][0]["h"])
        dist = (qx - x) ** 2 + (qy - y) ** 2
        if best is None or dist < best[0]:
            best = (dist, round(qx), round(qy))
    return best[1:]


for reg in regions:
    for g in reg["gates"]:
        back = [q for q in regions[g["region"]]["gates"] if q["region"] == reg["id"]] if g["region"] < len(regions) else []
        if back and reg["id"] < g["region"]:
            mine = [q for q in reg["gates"] if q["region"] == g["region"]]
            q = back[min(mine.index(g), len(back) - 1)]
            roads.append([reg["id"], g["region"], *edge(reg, g["x"], g["y"]), *edge(regions[g["region"]], q["x"], q["y"])])
for a, b in ((b, r["way"]) for b, r in CRYSTAL.items() if r.get("way") in areas and r["way"] not in CRYSTAL):  # the waystones between Giruvegan and the crystal
    p, q = ([areas[x]["x"] + areas[x]["layers"][0]["w"] / 2, areas[x]["y"] + areas[x]["layers"][0]["h"] / 2] for x in (a, b))
    roads.append([40, 39, *edge(regions[40], *q), *edge(regions[39], *p)])
world = dict(scale=SCALE, w=2048, h=1280, roads=roads)

# ---------------------------------------------------------------- pictures of gear. All others the app makes itself from the player's game: app/pictures.py
def menu_file(rel):
    """a menu picture from the HQ Preview Icons mod when it is there, otherwise the game's own"""
    p = os.path.join(HQ, "ff12data", *rel.split("/"))
    if HQ and os.path.isfile(p):
        with open(p, "rb") as f:
            return f.read()
    return v.read(rel)


# pictures of weapons, armor and accessories: content 1000 onwards, 64 to a file, each file with colours of its own
os.makedirs(os.path.join(IMG, "gear"), exist_ok=True)
BM = "ps2data/image/ff12/myoshiok/in/bin_menu/"
colours = as7.palettes(menu_file(BM + "item_clut.bin"))
drawn = 0
for k in range(7):
    for i, px in enumerate(as7.unpack(menu_file(BM + "item_gra%02d.as7" % k))):
        c = "%04X" % (0x1000 + k * 64 + i)
        if c in items and any(px):
            w_ = 128 if len(px) == 128 * 192 else 64
            with open(os.path.join(IMG, "gear", c + ".png"), "wb") as f:
                f.write(tim2.png(w_, len(px) // w_, [px[y:y + w_] for y in range(0, len(px), w_)], [x + (255 if n else 0,) for n, x in enumerate(colours[k])], 3))
            items[c]["pic"] = 1
            drawn += 1

zone_of = collections.defaultdict(list)
for z, L in ARD.items():
    for f in L:
        if f["name"] and z not in zone_of[f["name"]]:
            zone_of[f["name"]].append(z)
checks = []
for rid, r in rewards.items():
    at = reward_at.get(rid, [])
    e = dict(id=rid, area=r["Location"], name=r["Name"].replace("Rendeveous", "Rendezvous"), req=rules.at(r["Location"], r["Requirements"]), rank=int(r["Rank"] or 0), traits=[x for x in r["Traits"].split("|") if x])
    named = [q for q in at if q[1]]
    if at:
        e["where"] = [dict(area=a, **({"npc": n.get("name", ""), "pos": n.get("pos")} if n else {})) for a, n in (named or at)][:6]
    h = re.match(r"Hunt \d+: (.*)", r["Name"])
    if h:
        near = [a for a in areas if any(u["name"] == h[1] for f in areas[a]["foes"] for u in f["units"])]
        zones = {areas[a]["region"] for a in areas if a[:5] in zone_of[h[1]] and "region" in areas[a]}
        e["lair"] = dict(areas=near, regions=sorted(zones))
    checks.append(e)

shop_rows = rows("shops.csv")
shop_out = []



def sign(stages):
    """what kind of shop it is, by what it sells in the original game: the number of its sign"""
    kinds = {("Ability" + i[0] if items[i]["cat"] == "Ability" else items[i]["cat"]) for st in stages for i in st[2] if i in items}
    for n, only in enumerate(({"Weapon"}, {"Armor"}, {"Item"}, {"Ability3"}, {"Ability4"}, {"Gambit"})):
        if kinds and kinds <= only:
            return n
    goods = [i for i in {i for st in stages for i in st[2]} if i in items]  # potions with some arrows or accessories next to them
    plain, side = (sum(1 for i in goods if test(items[i])) for test in (lambda i: i["cat"] == "Item", lambda i: i["cat"] in ("Accessory", "Loot") or (i.get("stats") or {}).get("kind") == "ammo"))
    return 2 if plain and plain >= side and plain + side == len(goods) else 6


# the shop on board depends on the route: global_flag[2] in the aerodromes and in asp_a01
ROUTES = {29: "Rabanastre and Bhujerba", 30: "Rabanastre and Nalbina", 31: "Rabanastre and Archades", 32: "Nalbina and Archades", 33: "Nalbina and Balfonheim", 34: "Bhujerba and Balfonheim", 35: "Archades and Balfonheim"}
for i, s in enumerate(shops):
    shop_out.append(dict(index=i, name=npc_name(s["npc"]), stages=s["stages"], sign=sign(s["stages"]), **({"route": ROUTES[i], "req": rules.at("%s <-> %s Skyferry" % tuple(ROUTES[i].split(" and ")), "")} if i in ROUTES else {})))
# Bosses. The save has one byte for each; it is 2 once the boss is beaten. (byte, name, where, the enemies of the fight, its reward)
STORY = [(0xA41, "Air Cutter Remora", "naf_a02", "", ""),  # Open World starts after this one
         (0xA05, "Flans", "grm_c01", "Flan", "903B"), (0xA06, "Firemane", "grm_d01", "", "903C"), (0xA04, "Mimic Queen", "mic_c01", "", "903E"),
         (0xA27, "Judges", "rsn_d01", "Judge", ""), (0xA28, "Judge Ghis", "rsn_a01", "", ""), (0xA6B, "Garuda", "rwg_a01", "", ""), (0xA15, "Demon Wall (Second)", "rwg_b02", "Demon Wall", "9040"),
         (0xA3B, "Vossler", "rsn_z02", "", "918E"), (0xA11, "Elder Wyrm", "gol_c01", "", "9041"), (0xA08, "Tiamat", "hne_b01", "", "9042"), (0xA0B, "Vinuskar", "mrm_c01", "", "9043"),
         (0xA3C, "Judge Bergan", "bul_a02", "", ""), (0xA0E, "Mandragoras", "rui_d01", "Mandragora Prince|Alraune King|Onion Queen|Pumpkin Star|Topstalk", "9045"), (0xA0C, "Ahriman", "rui_c01", "", "9046"),
         (0xA29, "Doctor Cid (Draklor)", "dor_b01", "Doctor Cid", "918D"), (0xA0D, "Rafflesia", "mfr_b01", "", "9048"), (0xA09, "Daedalus", "gil_a02", "", "9049"), (0xA0A, "Tyrant", "gil_c02", "", "904A"),
         (0xA07, "Hydro", "rwf_c01", "", "904B"), (0xA34, "Pandaemonium", "rbl_c01", "", ""), (0xA35, "Slyt", "rbl_f01", "", ""), (0xA36, "Fenrir", "rbl_j01", "", ""),
         (0xA2B, "Gabranth (Pharos)", "dgl_g01", "Gabranth", ""), (0xA2A, "Doctor Cid (Pharos)", "dgl_g01", "Doctor Cid", "918F"), (0xA30, "Gabranth (Bahamut)", "bhm_b01", "Gabranth", ""),
         (0xA2C, "Vayne", "bhm_c01", "", ""), (0xA2D, "Vayne Novus", "bhm_c01", "", ""), (0xA2E, "The Undying", "bhm_d01", "", "")]
OPTIONAL = [(0xA14, "Demon Wall (First)", "rwg_b01", "Demon Wall", "903F"), (0xA6A, "Urutan Eater", "enw_a02", "", ""), (0xA03, "Earth Tyrant", "wdl_b01", "", "903D"), (0xA16, "King Bomb", "frs_b02", "", "9044"),
            (0xA0F, "Humbaba Mistant", "bds_f01", "", "904C"), (0xA10, "Fury", "bds_g01", "", "904D"), (0xA37, "Phoenix", "rbl_g02", "", ""), (0xA18, "Hell Wyrm", "rui_e01", "", "9047"),
            (0xCAF, "Omega Mark XII", "gil_i11", "", "905A")]
ESPERS = [(0xA19, "Belias", "rwg_d01", "", "9190"), (0xA21, "Mateus", "mrm_e01", "", "9191"), (0xA25, "Adrammelech", "ztc_d01", "", "9194"), (0xA1D, "Zalera", "mic_d01", "", "9195"),
          (0xA20, "Shemhazai", "gil_d01", "", "9192"), (0xA1F, "Hashmal", "dgl_h01", "", "9193"), (0xA1C, "C\u00fachulainn", "grm_f01", "", "9196"), (0xA22, "Zeromus", "mrm_g01", "", "9197"),
          (0xA23, "Exodus", "mnt_c01", "", "9198"), (0xA1E, "Famfrit", "dgl_g01", "", "918F"), (0xA1A, "Chaos", "bds_e01", "", "9199"), (0xA24, "Ultima", "gil_h01", "", "919A"), (0xA1B, "Zodiark", "hne_e01", "", "919B")]
MARK_BYTE = {n: 0xA42 + n for n in range(1, 38)} | {n: 0xA41 + n for n in range(27, 33)} | {26: 0xA40, 38: 0xA2F, 39: 0xA68, 40: 0xA13, 41: 0, 42: 0xA69, 43: 0xA3D, 44: 0xA38, 45: 0xA17}
beaten_in = collections.defaultdict(set)  # byte -> the areas whose script sets it to 2
for a in ids.values():
    src = load(AREAS, a) or ""
    named = {m[1]: int(m[2], 16) for m in re.finditer(r"global\s+u_char\s+(g_btl_\S+) = (0x[0-9a-f]+);", src)}
    for m in re.finditer(r"(g_btl_\S+) = 2;", src):
        if m[1] in named:
            beaten_in[named[m[1]]].add(a)


def boss(kind, at, name, area, who, check):
    """the fight with everything about its enemies: position in the zone's list, level, range, number in the script"""
    who, found = who.split("|") if who else [name], []
    for a in [area] if area else sorted(beaten_in[at]):
        L = ard(a[:5])
        for k, (u, l, r) in enumerate(re.findall(r"btlAtelSetUnit\((\d+)\).*?btlAtelSetLevel\((\d+), (\d+)", load(AREAS, a) or "", re.S)):
            n = L[int(u)]["name"] if int(u) < len(L) else ""
            if n in who:
                new, hp = dict(name=n, u=int(u), lv=int(l), k=k, **({"r": int(r)} if int(r) else {})), lambda x: L[x["u"]].get("at", [0, 0])[1]
                same = next((i for i, x in enumerate(found) if x["name"] == n), None)
                if same is None:
                    found.append(new)
                elif hp(new) > hp(found[same]):  # weaker ones with the same name are mirror images or the earlier part of the fight
                    found[same] = new
        if found:
            area = a
            break
    if not found:
        print("boss without data", name, area, sorted(beaten_in[at]))
    region = next((areas[a]["region"] for n in (7, 5, 3) for a in sorted(areas) if a[:n] == area[:n] and "region" in areas[a]), None)  # some battlefields are not on the map
    e = dict(id="%03X" % at if at else "x" + check, kind=kind, name=name, area=area, region=region, units=found, check=check)
    return {k: v for k, v in e.items() if v or v == 0}


bosses = [boss(kind, *b) for kind, L in (("story", STORY), ("optional", OPTIONAL), ("esper", ESPERS)) for b in L]
by_hunt = {int(c["name"][5:].split(":")[0]): c for c in checks if re.match(r"Hunt \d+:", c["name"])}
for n, c in sorted(by_hunt.items()):
    name = {41: "Ba'Gamnan"}.get(n, c["name"].split(": ")[1])  # that bill names who asks for help
    who = {33: "Cluckatrice|Chickatrice", 40: "Gilgamesh|Enkidu", 41: "Ba'Gamnan|Bwagi|Gijuk|Rinok"}.get(n, "")
    bosses.append(boss("hunt", MARK_BYTE[n], name, "enw_c01" if n == 41 else "", who, c["id"]))
for i in range(31):
    c = next(c for c in checks if c["id"] == "%04X" % (0x9090 + i))
    name = {12: "Rageclaw"}.get(i, c["name"].split(" - ")[0])
    bosses.append(boss("rare", 0xC90 + i, name, "", "", c["id"]))
foes = {z: [{k: f[k] for k in ("id", "n", "ways", "at", "per", "el", "moves", "arm", "air") if k in f} for f in L] for z, L in ARD.items() if L}
foe_names = {"%04X" % (0x4000 + i): n for i, n in enumerate(FOE) if n}
bazaar = gd.parse_bazaar(sec(57))
chances = gd.parse_chances(sec(6))
for c in sorted({k for L in foes.values() for f in L for w in f["ways"] for k in w[1:3]} | {x[0] for r in bazaar for x in r["gives"] + r["needs"]}):  # monographs and such: not in the Randomizer's list
    if c not in items:
        items[c] = dict(id=c, name=content_name(int(c, 16)), cat="Key", rank=0)
bazaar = [dict(r, name=word[9][i]) for i, r in enumerate(bazaar)]

# the names hints use for treasures -> [area, its first treasure, how many]
spots = {}
for a, l in treas.items():
    for r in l:
        spots.setdefault("%s - %s Treasure" % (r["Area"], r["Subarea"]), []).append([a, int(r["StartIndex"]), int(r["Count"])])
moogles = []  # where the moogles are that give out hints
for a in sorted(areas):
    p = os.path.join(RAREAS, a, "s.c")
    if os.path.exists(p):
        with open(p, encoding="utf-8", errors="replace") as h:
            s = h.read()
        if a == "byu_a01":  # the people here change places with each part of the street the player walks through; the moogle stands in the middle one
            areas[a]["npcs"].append(dict(actor="NPC01 2", name="Cartographers' Guild", generic="Cartographers' Guild", pos=[147.9, 122.8]))
        if "additem((0x8100" in s:
            moogles.append(a)
            who = re.findall(r"^actor (\S+)\(\d+\)", s[:s.index("additem((0x8100")], re.M)[-1]
            n = [n for n in areas[a]["npcs"] if n.get("generic") == "Cartographers' Guild"] or [n for n in areas[a]["npcs"] if n["actor"] in (who, who + "#0")]
            if len(n) != 1 or "pos" not in n[0]:
                sys.exit("who gives hints in %s? %s %s" % (a, who, n))
            n[0]["hints"] = 1

scripts = [{a: s for a in ids.values() for s in [load(root, a)] if s} for root in (AREAS, RAREAS)]
gifts, was = handouts.build(*scripts, areas, checks, prizes, items, [(b["check"], b["name"]) for b in bosses if b["kind"] == "rare"])

# ---------------------------------------------------------------- where the things lie that a script hands out, and rewards nobody in person gives
GLINT = {"906E", "906F", "9057", "9070", "9059"}  # their numbers also serve for something else in other towns
FILM = re.compile(r"_[wxyz]\d\d$")


def lies(a, c):
    """the places in an area where one gets something: [[x, z]]"""
    e = areas[a]
    L = e.get("layers") or []
    inside = lambda x, z: any(l["x0"] - 5 < x < l["x0"] + l["w"] + 5 and l["z0"] - 5 < z < l["z0"] + l["h"] + 5 for l in L)
    if not L:
        return []
    return [list(p) for p in area_scripts.spots(load(RAREAS, a) or load(AREAS, a), e["mid"], r"(?:additemmes|additem_47f|additem)\(0x%s\b" % c.lower(), inside)]


for g in gifts:
    at = {a: p for a in g["at"] for p in [lies(a, g.get("reward") or g["item"])] if p}
    if at:
        g["spots"] = at
for c in checks:
    if c["id"] in GLINT:
        c["where"] = [dict(area="dst_a07", pos=lies("dst_a07", c["id"])[0])]
    if "Trophy" in c["name"]:  # the man in Balfonheim hands out all of them a second time; they come from the rare game
        c["where"] = [w for w in c["where"] if w["area"] != "var_a04"] or c["where"]
    for w in c.get("where", []):
        if not w.get("pos"):
            p = lies(w["area"], c["id"])
            if p:
                w["pos"] = p[0]
                if len(p) > 1:
                    w["more"] = p[1:]

# ---------------------------------------------------------------- what magicks, technicks, things to use up, gambits and the enemies' own moves do
links = gd.action_links(sec(14))
moves = {i: dict(name=ACT[links[i][0]], **x) for i, x in enumerate(gd.parse_actions(sec(14), STATUS)) if links[i][0] < len(ACT) and ACT[links[i][0]] and "used" not in ACT[links[i][0]].lower()}
for i, (_, c, place) in enumerate(links):
    it = items.get("%04X" % c)
    if it and it["cat"] in ("Item", "Ability"):
        assert it["cat"] == "Item" or it["act"] == i, it
        assert it["name"].startswith(moves[i]["name"]), (it, moves[i])  # Meteorite A is just a Meteorite here
        it.update(dict(place=place) if it["cat"] == "Ability" else dict(mv=i, place=place))
arms = {"%04X" % (0x1000 + i): {k: x[k] for k in ("elem", "onhit", "hit") if k in x} for i, x in equip.items() if "%04X" % (0x1000 + i) not in items and (x.get("elem") or x.get("onhit"))}

roads_ = travel.build(areas, lambda a: load(RAREAS, a) or load(AREAS, a), ids, logic, set(rules.FREE), travel.icons(v, len(regions), ids), arrive, lambda i: KEY[int(i, 16) - 0x8000], warn)
roads = [r for r in roads if not {frozenset((regions[r[0]]["name"], regions[r[1]]["name"]))} & {*map(frozenset, travel.STALE)}]
world["roads"] = lines.between(roads, roads_["ways"], travel.MORE, {**roads_["same"], **twins}, regions, areas, {**shapes, **crystal_shapes})
for r in regions:
    if r["name"] in travel.FLY:
        r["fly"] = travel.FLY[r["name"]]

# the Trials: a hundred areas with treasures, five of them in a row before three numbers without one
trials = []
for n in range(100):
    a = ids[0x483 + n // 5 * 8 + n % 5]
    d = script_data(AREAS, a)
    trials.append(dict(area=a, chests=[dict(gd.parse_chest(d, tcount[a][0] + 24 * i), off=tcount[a][0] + 24 * i) for i in range(tcount[a][1])]))
start = gd.parse_start(sec(16))

twins = {a: b for a, b in {**roads_["same"], **twins}.items() if a in areas and "region" not in areas[a] and "region" in areas.get(b, {})}
for a in twins:
    areas[a].pop("doors", None)
out = dict(items=items, twins=twins, places=places, areas=areas, regions=regions, checks=checks, logic=logic, shops=shop_out, shopRows=shop_rows, bosses=bosses, foes=foes, foeNames=foe_names, bazaar=bazaar, chances=chances,
           statuses=STATUS, augments=AUGS, licenses=licenses, prizes=prizes, world=world, spots=spots, moogles=moogles, gifts=gifts, was=was, trials=trials, start=start, hints=len(HINTS), boards=boards, moves=moves, shades=gd.parse_shades(sec(14)), arms=arms, states=[list(s) for s in STATES], travel=roads_,
           acts=gd.parse_acts(ACT, dict(enumerate(LIC[:18])), {i: x["name"] for i, x in items.items() if i[0] == "0"}))
for e in areas.values():
    if e.get("name"):
        e["name"] = e["name"].replace("(water is", "(Water Is").replace("drained)", "Drained)")
with open(os.path.join(APP, "data", "game.json"), "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
os.remove(raw.name)
used = {l["shape"] for e in areas.values() for l in e.get("layers", []) if l.get("shape")}
shapes = {k: s for k, s in {**shapes, **crystal_shapes}.items() if k in used}
with open(SHAPES, "w", encoding="utf-8") as f:
    json.dump(shapes, f, separators=(",", ":"))

print("items", len(items), "| areas", len(areas), "| rooms with map", len(rooms), "| regions", len(regions))
print("pictures", drawn, "| recipes", len(bazaar), "| enemies", sum(map(len, foes.values())))
print("chests", sum(len(a["chests"]) for a in areas.values()), "| npcs", sum(len(a["npcs"]) for a in areas.values()),
      "with pos", sum("pos" in x for a in areas.values() for x in a["npcs"]), "| foe groups", sum(len(a["foes"]) for a in areas.values()),
      "with spots", sum(any(u["spots"] for u in x["units"]) for a in areas.values() for x in a["foes"]))
print("overlapping regions", overlaps, "| roads", len(world["roads"]), "| world spread", min(r["box"][0] for r in regions), min(r["box"][1] for r in regions), max(r["box"][0] + r["box"][2] for r in regions), max(r["box"][1] + r["box"][3] for r in regions))
print("places entered through a door", sum("doors" in a for a in areas.values()))
print("checks", len(checks), "located", sum("where" in c for c in checks), "| unlocated", [c["name"] for c in checks if "where" not in c][:40])
print("equipment without licence", len(no_lic), no_lic[:12])
print("region names", [(r["id"], r["name"], len(r["rooms"])) for r in regions])
print("treasure areas with no map", [a for a in treas if "region" not in areas.get(a, {}) and a[:3] != "tri"])
sa = collections.defaultdict(list)
for a, e in areas.items():
    for n in e["npcs"]:
        if "shop" in n:
            sa[n["shop"]].append((a, "pos" in n, "region" in e or "doors" in e))
print("shops never placed", [(i, s["name"]) for i, s in enumerate(shop_out) if i not in sa])
print("shops no position", {i: q for i, q in sa.items() if not any(x[1] and x[2] for x in q)})
print("ways", len(roads_["ways"]), "| crystals", len(roads_["crystals"]), "| anchors", len(roads_["anchors"]), "| states", len(STATES), "| moves", len(moves), "| told about", sum("help" in i for i in items.values()))
print("warnings", *warn, sep="\n  ")
print("moogles", len(moogles), "| hints", len(HINTS), "| treasure names", len(spots))
print("free places", sorted(rules.FREE))
