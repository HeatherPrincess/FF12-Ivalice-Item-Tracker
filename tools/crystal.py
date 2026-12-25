"""The Great Crystal. The game has no map of it, but one script serves all its rooms and knows them all: which side of a room leads where,
which waystone goes to which other one, and which gates each gate stone opens, for how long. From that this makes a map.

Every room is a hexagon with up to six ways out: 1 north, 2 north-east, 3 south-east, 4 south, 5 south-west, 6 north-west."""
import collections, math, os, re

CENTRE, HEX, EDGE = (76, 86), 36, 50  # of every room, in its own coordinates; from the middle to a wall and to the end of a way out
DIRS = {n: (math.sin((n - 1) * math.pi / 3), -math.cos((n - 1) * math.pi / 3)) for n in range(1, 7)}
UPPER, LOWER = "gil_g01", "gil_j01"  # two rooms, for the two versions of the script
NUM = r"(0x[0-9a-f]+|\d+)"


def _script(folder, a):
    with open(os.path.join(folder, a, "s.c"), encoding="utf-8", errors="replace") as f:
        return f.read()


def read(folder, ids):
    """-> {area: {sides: {1-6: area}, way: area, stone: seconds or 0, gates: {1-6: area of the stone}}}. ids: {number of an area: its name}"""
    out = {}
    for name in (UPPER, LOWER):
        s = _script(folder, name)
        var = {o: re.search(r"import scratch2 \w+\s+(scratch2_var_\d+) = 0x%x;" % o, s)[1] for o in range(0x82, 0x8E, 2)}
        d = re.search(r"\nactor Map_Director\(0\)(.*?)(?=\nactor )", s, re.S)[1]
        part = re.split(r"\n\t\t\tcase %s:" % NUM, d[d.index("switch (nowmap())"):])
        rooms = {int(part[i], 0): part[i + 1] for i in range(1, len(part), 2)}
        # the stones: in which room each one stands, by the bit it sets
        stone = {}
        for m, bit in re.findall(r"case %s:\s*if \(\(mp_gil_c_magic_flg & (\d+)\)\)" % NUM, s):
            stone["flg", int(bit)] = ids[int(m, 0)], 0
        for m, secs, bit in re.findall(r"case %s:\s*local_var_\w+ = \d+;\s*global_var_3 = %s;\s*global_var_4 = \w+;\s*mp_gil_c_magicf_flg1 = \(mp_gil_c_magicf_flg1 & (\d+)\);" % (NUM, NUM), s):
            stone["f_flg1", 255 - int(bit)] = stone["f_flg2", 255 - int(bit)] = ids[int(m, 0)], int(secs, 0)
        for mid, t in rooms.items():
            a = ids.get(mid)
            if a in out or not (a or "").startswith("gil_"):
                continue
            r = dict(sides={}, gates={})
            for n, o in enumerate(range(0x82, 0x8E, 2), 1):
                to = re.findall(r"\b%s = %s;" % (var[o], NUM), t)
                if to and int(to[-1], 0) in ids:
                    r["sides"][n] = ids[int(to[-1], 0)]
            w = re.search(r"(file_var_s\d+)_6 = (\d+);(?:(?!_7 = )[^\n]*\n)*\s*\1_7 = %s;" % NUM, t)
            if w and int(w[2]) and int(w[3], 0) in ids:
                r["way"] = ids[int(w[3], 0)]
            for kind, bit, b in re.findall(r"if \(\(mp_gil_c_magic(\w*flg\d?) & (\d+)\)\)\s*\{(.*?)\n\t\t\t\t\}", t, re.S):
                side = re.search(r"setmapidfloor\(1(\d), 0, [01]\)", b)
                if side:
                    r["gates"][int(side[1])] = stone[kind.lstrip("_"), int(bit)][0]
            out[a] = r
        for a, secs in stone.values():
            out[a]["stone"] = secs
    for a, r in out.items():  # Ultima's room does not know its own way back
        for b in r["sides"].values():
            if a not in out[b]["sides"].values() and not out[b]["sides"]:
                out[b]["sides"][4] = a
    used = {b for r in out.values() for b in [*r["sides"].values(), r.get("way")]}
    return {a: r for a, r in out.items() if a in used or r["sides"] and a in ids.values()}


# ---------------------------------------------------------------- the map
SIDE = {1: "North", 2: "North-east", 3: "South-east", 4: "South", 5: "South-west", 6: "North-west"}
STEP_X, STEP_Y = 114, 132  # the rooms stand on a honeycomb, with room for the ways in between
GRID = """
g10  .   .  g06  .   .   .  f03  .   .   .  e05  .   .   .  i05  .   .   .   .   .   .   .   .
 .   .   .  g05  .   .  f02 f01  .   .  e06 e01  .   .  i04  .  i03 i07  .   .   .   .  h01 l03
 .  g04 g01  .   .   .  f04  .   .   .  e02 e03  .   .   .  i06 i02 i01  .   .  l04 l01 l02  .
 .  g03 g02  .   .   .  f05  .   .   .  e04  .   .   .   .  i08  .   .   .   .   .   .   .   .
 .   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .   .
 .   .   .  j06 j04 j16  .   .   .   .   .   .  i09  .   .   .   .   .   .  k03  .  k05  .   .
 .   .   .  j10 j02 j14 j17 j13 j15 j09  .   .  i11  .   .   .   .   .   .  k14 k15 k11 k07 k09
 .   .   .  j08 j12 j18 j19  .  j11 j07  .   .   .   .   .   .   .   .  k01 k16 k17 k13  .   .
 .   .   .   .   .   .  j20 j03 j01  .   .   .   .  j21  .   .   .  k08 k02 k18  .   .   .   .
 .   .   .   .   .   .  j05  .   .   .   .   .  j22  .   .   .   .  k06 k04 k10 k12  .   .   .
"""
# the parts of the crystal, by the start of a room's number
LEVELS = {"gil_g10": "Crystal Core", "gil_g": "Level 7: Trahk", "gil_f": "Level 6: Bhrum", "gil_e": "Level 5: Kabonii", "gil_i": "Level 4: Dhebon", "gil_j": "Level 3: Sirhru", "gil_k": "Level 2: Uldobi",
          "gil_l": "Level 1: Kanbhru", "gil_h": "Level 1: Kanbhru", "gil_i09": "Dhebon, Far Side", "gil_i11": "Dhebon, Far Side", "gil_j21": "Sirhru, Far Side", "gil_j22": "Sirhru, Far Side"}
LOWER_PART = "hijkl"  # these levels are what the Randomizer calls the depths of the Great Crystal


def shape(sides):
    """the outline of a room with its ways out, as in shapes.json: "x y dx dy ..." in twentieths of a unit"""
    out, half, r = [], 7, HEX / math.cos(math.pi / 6)
    for n in range(1, 7):
        (dx, dy), t = DIRS[n], (n - 1.5) * math.pi / 3
        out.append((r * math.sin(t), -r * math.cos(t)))  # the corner before this side
        if n in sides:
            for along, across in ((HEX, -half), (EDGE, -half), (EDGE, half), (HEX, half)):
                out.append((dx * along - dy * across, dy * along + dx * across))
    pts = [(round((x + EDGE) * 20), round((y + EDGE) * 20)) for x, y in out]
    return " ".join("%d %d" % p for p in [pts[0]] + [(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:])])


def build(folder, ids, areas, region, shapes):
    """puts all rooms into a region: their places and outlines, the ways between them, waystones and gate stones"""
    rooms, at = read(folder, ids), {}
    for r, line in enumerate(GRID.strip("\n").split("\n")):
        for c, a in enumerate(line.split()):
            if a != ".":
                at["gil_" + a] = c * STEP_X, r * STEP_Y + (c % 2) * STEP_Y // 2
    assert set(at) == set(rooms), set(at) ^ set(rooms)
    out = lambda a, n, far=EDGE: (at[a][0] + DIRS[n][0] * far, at[a][1] + DIRS[n][1] * far)
    region.update(rooms=sorted(at), links=[], gates=[], ways=[], bars=[], labels=[])
    for a, r in sorted(rooms.items()):
        e = areas[a]
        shapes[a + "_c"] = shape(r["sides"])
        e.update(region=region["id"], x=at[a][0] - EDGE, y=at[a][1] - EDGE, layers=[dict(shape=a + "_c", x0=CENTRE[0] - EDGE, z0=CENTRE[1] - EDGE, w=2 * EDGE, h=2 * EDGE, floor=0)])
        e.pop("nomap", None)
        e["exits"] = []
        for n, b in sorted(r["sides"].items()):
            back = next(k for k, x in rooms[b]["sides"].items() if x == a)
            gate = r["gates"].get(n) or rooms[b]["gates"].get(back)
            e["exits"].append(dict(to=[b], side=SIDE[n], **({"gate": gate} if gate else {})))
            if (a, n) < (b, back):
                p, q = out(a, n), out(b, back)
                t = min(90, math.dist(p, q) * .45)
                region["links"].append([a, b, *(round(v) for v in (*p, *q, *out(a, n, EDGE + t), *out(b, back, EDGE + t)))])
            if n in r["gates"]:  # a bar across the way
                (x, y), (dx, dy) = out(a, n, EDGE - 5), DIRS[n]
                region["bars"].append([round(v, 1) for v in (x - dy * 11, y + dx * 11, x + dy * 11, y - dx * 11)])
        if "way" in r:
            e["way"] = r["way"]
            if r["way"] in at and a < r["way"]:
                region["ways"].append([*at[a], *at[r["way"]]])
        if "stone" in r:
            e["stone"] = dict(seconds=r["stone"], opens=sorted([b, SIDE[n]] for b, q in rooms.items() for n, s in q["gates"].items() if s == a))
    parts = collections.defaultdict(list)
    for a in at:
        areas[a]["level"] = LEVELS.get(a) or LEVELS[a[:5]]
        parts[areas[a]["level"]].append(at[a])
    for name, p in parts.items():
        region["labels"].append([name, round((min(x for x, _ in p) + max(x for x, _ in p)) / 2), min(y for _, y in p) - EDGE - 20])
    return rooms
