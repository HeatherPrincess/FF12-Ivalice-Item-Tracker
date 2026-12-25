"""Reads what the Randomizer changed (equipment, shops, rewards, chests, licences, enemies, bazaar) from its output folder.
Only reads files. If something is missing the original game data is used for that part."""
import os, re, struct
import ff12text
import gamedata as gd

BIN = "ps2data/image/ff12/test_battle/us/binaryfile/"
PACK = BIN + "battle_pack.bin.dir/section_%03d.bin"
EBP = "ps2data/plan_master/us/plan_map/%s/%s/global/%s.ebp"
ARD = "ps2data/plan_master/in/plan_map/%s/area/%s.ard"
HELP = BIN + "listhelp_daijinamono.bin"  # what the game says about each key item
MEMBERS = 0x20 + 4 * 0x76  # the price of item B076
TRIALS = 0x483  # the area of the first stage
SPOTS = ["rando", "mods/deploy/ff12data", "mods/ff12data", "mods/deploy", "ff12data", ""]


def locate(folder):
    """The folder that directly contains ps2data, or None"""
    if not folder:
        return None
    for s in SPOTS:
        p = os.path.join(folder, *s.split("/")) if s else folder
        if os.path.isdir(os.path.join(p, "ps2data")):
            return p
    return None


def stamp(root):
    """when this seed was made; 0 if that cannot be told"""
    times = [0]
    for rel in (HELP, PACK % 37, PACK % 39, BIN + "battle_pack.bin"):
        try:
            times.append(os.path.getmtime(os.path.join(root, *rel.split("/"))))
        except OSError:
            pass
    return max(times)


def identity(root):
    """which seed this is: {"id": ..., "number": ...}. The Open World Randomizer leaves a line for the title screen, with the
    number of the seed and pictures that stand for its settings"""
    try:
        with open(os.path.join(root, "titleInfo.txt"), encoding="utf-8", errors="replace") as f:
            line = " ".join(f.read(500).split())
        m = re.search(r"Seed: *([^ {]+)", line)
        if m:
            return dict(id=line, number=m[1][:40])
    except OSError:
        pass
    return dict(id="made %d" % stamp(root), number="")


def from_game(tables, base):
    """tables: {name: (bytes, address)} out of the running game -> what differs from the original game. A part that is missing here is original."""
    names = {int(k): x["name"] for k, x in base["augments"].items()}
    (e, ea), (s, sa), (l, la), (p, pa), (b, ba) = (tables[k] for k in ("equipment", "shops", "licenses", "prizes", "bazaar"))
    out = {}
    gear = {"%04X" % (0x1000 + i): x for i, x in gd.parse_equipment(e, base["statuses"], names, ea).items()}
    if any(gear.get(i) != x["stats"] for i, x in base["items"].items() if "stats" in x):
        out["equipment"] = gear
    shops = [x["stages"] for x in gd.parse_shops(s, sa)]
    if len(shops) != len(base["shops"]):
        raise ValueError("other shops than expected")
    if shops != [x["stages"] for x in base["shops"]]:
        out["shops"] = shops
    lic = gd.parse_licenses(l, [x["name"] for x in base["licenses"]], la)
    if [(x["lp"], x["contents"]) for x in lic] != [(x["lp"], x["contents"]) for x in base["licenses"]]:
        out["licenses"] = lic
    prizes = gd.parse_rewards(p, pa)
    was = lambda k: base["prizes"].get(k, dict(gil=0, items=[]))
    if any(x["gil"] != was(k)["gil"] or x["items"] and x["items"] != was(k)["items"] for k, x in prizes.items()):  # originally some items are handed out by scripts instead
        out["prizes"] = prizes
    bazaar = gd.parse_bazaar(b, ba)
    if bazaar != [{k: v for k, v in x.items() if k != "name"} for x in base["bazaar"]]:
        out["bazaar"] = bazaar
    try:
        chances = gd.parse_chances(*tables["chances"])
        if chances != base["chances"]:
            out["chances"] = chances
    except (KeyError, ValueError, struct.error, IndexError):  # only a detail; everything else still counts
        pass
    return out


def load(root, base):
    """root: folder holding ps2data; base: the original game data. Returns only what differs in kind."""
    def get(rel):
        p = os.path.join(root, *rel.split("/"))
        if not os.path.isfile(p):
            return None
        with open(p, "rb") as f:
            return f.read()

    out, found = {}, []

    def part(name, label, fn):
        try:
            r = fn()
        except (struct.error, IndexError, ValueError, AssertionError):
            return found.append(label + " (unreadable, using original)") if label else None
        if r:
            out[name] = r
            if label:
                found.append(label)

    pack = get(BIN + "battle_pack.bin")

    def section(n):
        d = get(PACK % n)
        if d is None and pack:
            o = struct.unpack_from("<2I", pack, 4 + 4 * n)
            d = pack[o[0]:o[1]]
        return d

    names = {int(k): x["name"] for k, x in base["augments"].items()}

    def words(n):
        """one of the game's lists of names (section 61); some randomizers leave each list in a file of its own"""
        d = get((PACK % 61) + ".dir/section_%03d.bin" % n)
        if d:
            return ff12text.pack(struct.pack("<3I", 1, 12, 12 + len(d)) + d)[0]
        d = section(61)
        lists = ff12text.pack(d) if d else []
        return lists[n] if n < len(lists) else []

    def passives():
        """what a passive does, with this seed's numbers in it"""
        now = words(10)
        return {k: now[int(k)] for k, x in base["augments"].items() if int(k) < len(now) and now[int(k)] and "used" not in now[int(k)].lower() and now[int(k)] != x["text"]}

    def equipment():
        d = section(13)
        return d and {"%04X" % (0x1000 + i): x for i, x in gd.parse_equipment(d, base["statuses"], names).items()}

    def shops():
        d = section(39)
        return d and [s["stages"] for s in gd.parse_shops(d)]

    def licenses():
        d = section(12)
        boards = [get(BIN.replace("/us/", "/in/") + "board_%d.bin" % (i + 1)) for i in range(12)]
        if not d and not any(boards):
            return None
        now = words(3)  # licences that hold other things than originally got new names as well
        names_ = [now[i] if i < len(now) and now[i] else l["name"] for i, l in enumerate(base["licenses"])]
        L = gd.parse_licenses(d, names_) if d else [dict(l) for l in base["licenses"]]
        for i, l in enumerate(L):
            l["jobs"] = [j for j in base["licenses"][i].get("jobs", [])] if i < len(base["licenses"]) else []
        for j, b in enumerate(boards):
            if b:
                on = gd.parse_board(b)
                for i, l in enumerate(L):
                    has = gd.JOBS[j] in l["jobs"]
                    if i in on and not has:
                        l["jobs"].append(gd.JOBS[j])
                    if i not in on and has:
                        l["jobs"].remove(gd.JOBS[j])
        return L

    def boards():
        """where each licence lies: for each board [[square, licence], ...]"""
        d = [get(BIN.replace("/us/", "/in/") + "board_%d.bin" % (i + 1)) for i in range(12)]
        r = [sorted([i, x] for x, i in gd.parse_board(b).items() if x < len(base["licenses"])) if b else base["boards"][k] for k, b in enumerate(d)]
        return r != base["boards"] and r

    def helps():
        """what the menus say about magicks, technicks, things to use up and gambits, where a randomizer wrote something else"""
        r = {}
        for f in ("listhelp_action.bin", "listhelp_targetchip.bin"):
            d = get(BIN + f)
            r.update(ff12text.st2e(d) if d else {})
        return {c: x for c, x in gd.help_lines(r, base["items"]).items() if x != base["items"][c].get("help")}

    def moves():
        """what magicks and enemies' own moves do, where it is not as in the original game"""
        d = section(14)
        return d and {str(i): dict(x, name=base["moves"][str(i)]["name"]) for i, x in enumerate(gd.parse_actions(d, base["statuses"]))
                      if str(i) in base["moves"] and x != {k: y for k, y in base["moves"][str(i)].items() if k != "name"}}

    def shades():
        """what Shades of Black can cast, where it is not as in the original game"""
        d = section(14)
        l = d and gd.parse_shades(d)
        return l if l and l != base.get("shades") else None

    def jobs():
        """what the licence boards are called now: [short, long], or None"""
        d, t = get(BIN + "menu_command.bin"), get(BIN + "menu_message.bin")
        short = ff12text.entries(d) if d else {}
        about = ff12text.entries(t) if t else {}
        r = [ff12text.dec(short.get(0x2774 + i, b"")).strip() for i in range(12)]
        if not all(r) or r == gd.JOBS:
            return None
        full = [ff12text.dec(about.get(0x55F0 + i, b"").split(b"\x02")[0]).strip() for i in range(12)]  # the first line, where the original only describes the job
        return [[a, b if 0 < len(b) < 50 and not b.endswith(".") else ""] for a, b in zip(r, full)]

    def chests():
        r = {}
        for a, e in base["areas"].items():
            if not e["chests"]:
                continue
            d = get(EBP % (a[:5], a, a))
            if d and d[:3] == b"EBP":
                s0 = d[struct.unpack_from("<I", d, 0x10)[0]:]
                r[a] = [dict(gd.parse_chest(s0, c["off"]) or c, off=c["off"]) for c in e["chests"]]
        return r

    def foes():
        r = {}
        for z in base["foes"]:
            d = get(ARD % (z, z))
            if d:
                r[z] = gd.parse_foes(d)
        return r

    def levels():
        """areas where the script puts other enemies or levels than the original one"""
        r = {}
        for a, e in base["areas"].items():
            if not e["foes"]:
                continue
            d = get(EBP % (a[:5], a, a))
            if d and d[:3] == b"EBP":
                now = gd.parse_levels(d)
                was = [(u["k"], [u["u"], u["lv"], u.get("r", 0)]) for f in e["foes"] for u in f["units"]]
                if len(now) == e["spawns"] and any(now[k] != x for k, x in was):  # another number of groups: a script made anew, which cannot be matched
                    r[a] = now
        return r

    def hints():
        """the lines of each hint the moogles can give; how exact they are was chosen when the seed was made"""
        d = get(HELP)
        texts = ff12text.entries(d) if d else {}
        r = [[x for x in (ff12text.dec(l).strip() for l in texts.get(0x30D40 + 0x100 + i, b"").split(b"\x02")) if " has " in x] for i in range(base["hints"])]
        return any(r) and r

    part("equipment", "equipment stats", equipment)
    part("augments", "", passives)
    part("shops", "shop stock", shops)
    part("licenses", "licences and job boards", licenses)
    part("boards", "", boards)
    part("helps", "", helps)
    part("moves", "", moves)
    part("shades", "", shades)
    part("jobs", "", jobs)
    part("prizes", "quest and hunt rewards", lambda: (lambda d: d and gd.parse_rewards(d))(section(37)))
    part("chests", "chest contents", chests)
    if "chests" in out:  # newer versions number the treasures of each area from 0 on, so the game only knows about those of the area you are in
        flags = [c["flag"] for l in out["chests"].values() for c in l if c["flag"] != 255]
        out["chestsByArea"] = len(flags) > 16 and max(flags) < 16

    def treasures():
        """what each line of the list of opened treasures stands for, which the Randomizer's script keeps in the running game:
        a treasure of an area, 'trial12:0' for one of a stage of the Trials, '' for an urn (those are rewards of their own)"""
        area, r = {e["mid"]: a for a, e in base["areas"].items()}, []
        at = {(a, c["flag"]): c["off"] for a, l in out.get("chests", {}).items() for c in l if c["flag"] != 255}
        for line in (get("treasureIcons.txt") or b"").decode("ascii", "replace").split():
            f = line.split(",")
            mid, n = int(f[0], 16), int(f[1])
            stage = divmod(mid - TRIALS, 8)  # five stages in a row, then three numbers without one
            off = at.get((area.get(mid), n))
            r.append("" if len(f) > 4 else "%s:%d" % (area[mid], off) if off is not None else "trial%d:%d" % (stage[0] * 5 + stage[1] + 1, n) if 0 <= stage[0] < 20 and stage[1] < 5 else "")
        return r

    part("treasures", "", treasures)

    def trials():
        """what is in the treasures of the Trials, stage by stage; a stage without a file is as it was"""
        r = []
        for t in base["trials"]:
            a = t["area"]
            d = get(EBP % (a[:5], a, a))
            s0 = d[struct.unpack_from("<I", d, 0x10)[0]:] if d and d[:3] == b"EBP" else None
            r.append([dict(s0 and gd.parse_chest(s0, c["off"]) or c, off=c["off"]) for c in t["chests"]])
        return r

    part("trials", "", trials)
    part("start", "", lambda: (lambda d: gd.parse_start(d) if d else base["start"])(section(16)))
    part("foes", "enemies and what they carry", foes)
    d = section(28)  # prices. The Randomizer keeps who joins where in the price of an item that does not exist, a digit to the base of 6 for each place
    n = struct.unpack_from("<I", d, MEMBERS)[0] if d and len(d) >= MEMBERS + 4 else 44790  # without the file it is as in the original game
    order = [n // 6 ** i % 6 for i in range(6)]
    if sorted(order) == list(range(6)):
        part("order", "" if order == list(range(6)) else "party members", lambda: order)
    part("levels", "enemy levels", levels)
    part("bazaar", "bazaar recipes", lambda: (lambda d: d and gd.parse_bazaar(d))(section(57)))
    part("chances", "", lambda: (lambda d: d and (lambda x: x != base["chances"] and x)(gd.parse_chances(d)))(section(6)))
    part("hints", "moogle hints", hints)
    out["found"] = found
    return out
