"""The lines between the areas of a region, as the game's own map draws them, and those between the regions."""
import heapq, math, random

FAR = 150  # ends that lie further away from their area than this belong to nothing one can see
NEAR = 45  # ways that start and end this close to each other are the same way
DEEP = 4   # so far a line goes on under an area, so that its corners do not stick out where the outline is slanted
SHORT = 12  # some lines of the game end this much before their area
ORDER = 24  # in which order the dashed lines get their lanes: of many random ones the one with the fewest crossings


def _loops(e, shapes):
    """the outline of an area, in the units of its region"""
    first, out = e["layers"][0], []
    for l in e["layers"]:
        dx, dy = e["x"] + l["x0"] - first["x0"], e["y"] + l["z0"] - first["z0"]
        for text in shapes[l["shape"]].split(";") if l.get("shape") in shapes else []:
            n, x, y, loop = [int(q) for q in text.split()], 0, 0, []
            for i in range(0, len(n) - 1, 2):
                x, y = x + n[i], y + n[i + 1]
                loop.append((x / 20 + dx, y / 20 + dy))
            out.append(loop)
        if l.get("shape") not in shapes:
            out.append([(dx, dy), (dx + l["w"], dy), (dx + l["w"], dy + l["h"]), (dx, dy + l["h"])])
    return out


def reach(loops, x, y):
    """-> (how far away the outline is, 0 inside of it, and its closest point)"""
    best, inside = (math.inf, x, y), False
    for loop in loops:
        for (ax, ay), (bx, by) in zip(loop, loop[1:] + loop[:1]):
            ux, uy = bx - ax, by - ay
            t = max(0, min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy or 1)))
            m = math.hypot(ax + ux * t - x, ay + uy * t - y)
            if m < best[0]:
                best = (m, ax + ux * t, ay + uy * t)
            if (ay <= y) != (by <= y) and x < ax + (y - ay) * ux / uy:
                inside = not inside
    return (0, x, y) if inside else best


def crossings(loops, p, q):
    """where the straight line through p and q runs inside of an area: [(from, to), ...], 0 at p and 1 at q"""
    dx, dy, at = q[0] - p[0], q[1] - p[1], []
    for loop in loops:
        for (ax, ay), (bx, by) in zip(loop, loop[1:] + loop[:1]):
            s, t = (ax - p[0]) * dy - (ay - p[1]) * dx, (bx - p[0]) * dy - (by - p[1]) * dx  # which side of the line the corners are on
            if (s <= 0) != (t <= 0):
                x, y = ax + (bx - ax) * s / (s - t), ay + (by - ay) * s / (s - t)
                at.append(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))
    at.sort()
    return list(zip(at[::2], at[1::2]))


def trim(a, b, p, q, deep=DEEP, more=SHORT, again=False):
    """only the part of a line that lies between the outlines a and b, and a little under each of them. The game's own lines run far into the areas, and even out on the other side.
    -> (p, q), or None if the two areas touch there"""
    long = math.dist(p, q)
    if long < .01:
        return None
    inside = lambda loops: [c for c in crossings(loops, p, q) if c[1] >= -more / long and c[0] <= 1 + more / long]
    pairs = [(v[0] - u[1], u, v) for u in inside(a) for v in inside(b) if u[0] < v[0] and u[1] < v[1]]
    at = lambda t: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
    if pairs:
        gap, u, v = min(pairs)
        if gap * long < .5:
            return None
        return at(u[1] - min(deep / long, (u[1] - u[0]) / 2)), at(v[0] + min(deep / long, (v[1] - v[0]) / 2))
    def onto(loops, x):  # it misses an area by a hair: a little into it
        m, *y = reach(loops, *x)
        return [y[k] + (y[k] - x[k]) / m * 2 for k in (0, 1)] if m else x
    p, q = p if inside(a) else onto(a, p), q if inside(b) else onto(b, q)
    return trim(a, b, p, q, deep, more, True) if not again else (p, q)


def straight(region, areas, shapes):
    """region["links"]: [area, area, x, y, x, y]. The game lists most lines from both sides, and in some of them the two ends are the wrong way around"""
    loops, out = {a: _loops(areas[a], shapes) for a in region["rooms"]}, []
    for a, b, *l in region["links"]:
        if a > b:
            a, b, l = b, a, l[2:] + l[:2]
        p, q = l[:2], l[2:]
        if reach(loops[a], *q)[0] + reach(loops[b], *p)[0] < reach(loops[a], *p)[0] + reach(loops[b], *q)[0]:
            p, q = q, p
        if not any(o[:2] == [a, b] and math.dist(o[2:4], p) < 3 and math.dist(o[4:], q) < 3 for o in out):
            out.append([a, b, *p, *q])
    cut = [(o[:2], trim(loops[o[0]], loops[o[1]], o[2:4], o[4:])) for o in out]
    region["links"] = sorted([*ab, *c[0], *c[1]] for ab, c in cut if c)


def tidy(region, areas, shapes):
    """the same for Bahamut, whose areas do not stand where the game's map has them: every way becomes one line from outline to outline"""
    loops = {a: _loops(areas[a], shapes) for a in region["rooms"]}
    ways = {}
    for a, b, x1, y1, x2, y2 in region["links"]:
        if a > b:
            a, b, x1, y1, x2, y2 = b, a, x2, y2, x1, y1
        (m, *p), (n, *q) = reach(loops[a], x1, y1), reach(loops[b], x2, y2)
        ways.setdefault((a, b), []).append((min(m, n) > FAR, p, q))
    out = []
    for (a, b), l in sorted(ways.items()):
        groups = []
        for lost, p, q in sorted(l):
            if lost and groups:
                continue
            for g in groups:
                if all(math.dist(p, r) < NEAR and math.dist(q, s) < NEAR for r, s in g):
                    g.append((p, q))
                    break
            else:
                groups.append([(p, q)])
        for g in groups:
            p, q = ([sum(w[k][i] for w in g) / len(g) for i in (0, 1)] for k in (0, 1))
            c = trim(loops[a], loops[b], reach(loops[a], *p)[1:], reach(loops[b], *q)[1:])
            if c:
                out.append([a, b, *c[0], *c[1]])
    region["links"] = out


class Ground:
    """The whole map in small squares, with what it costs a dashed line to go there: areas and the lines inside of a region keep it away, and so do other dashed lines.
    So every line has a lane of its own, and two of them only cross where there is no other way"""
    CELL, LANE = 12, 5             # units per square, squares two dashed lines keep from each other
    IN, LINK, CROSS, BESIDE = 60, 14, 30, 3  # what a step costs more: in an area, over a line inside of a region, over another dashed line, next to one
    NEXT_TO = {0: 60, 1: 4, 2: 3, 3: 1.6, 4: .8}  # so many squares away from an area

    def __init__(self, rooms, links):
        self.fixed, self.taken, near = {}, {}, {}
        for loops in rooms:
            rows, edge = {}, set()
            for loop in loops:
                for (ax, ay), (bx, by) in zip(loop, loop[1:] + loop[:1]):
                    edge.update(self.squares((ax, ay), (bx, by)))
                    for j in range(math.ceil(min(ay, by) / self.CELL - .5), math.ceil(max(ay, by) / self.CELL - .5)):
                        rows.setdefault(j, []).append(ax + ((j + .5) * self.CELL - ay) * (bx - ax) / (by - ay))
            for j, xs in rows.items():
                xs.sort()
                for u, v in zip(xs[::2], xs[1::2]):
                    for i in range(math.ceil(u / self.CELL - .5), math.ceil(v / self.CELL - .5)):
                        self.fixed[i, j] = self.IN
            self.around(near, edge, self.NEXT_TO)
        for p, q in links:
            self.around(near, self.squares(p, q), {0: self.LINK, 1: self.LINK})
        for c, v in near.items():
            self.fixed[c] = max(v, self.fixed.get(c, 0))

    def cell(self, x, y):
        return int(x // self.CELL), int(y // self.CELL)

    def squares(self, p, q):
        n = int(math.dist(p, q) / self.CELL * 2) + 1
        return {self.cell(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n) for i in range(n + 1)}

    @staticmethod
    def around(cost, cells, by):
        """by: {how many squares away: cost}. The highest one counts"""
        far = max(by)
        ring = [(x, y, by[max(abs(x), abs(y))]) for x in range(-far, far + 1) for y in range(-far, far + 1)]
        for i, j in cells:
            for x, y, v in ring:
                if cost.get((i + x, j + y), 0) < v:
                    cost[i + x, j + y] = v

    def take(self, line, back=False):
        """this lane is taken now, or free again"""
        own = {}
        self.around(own, set().union(*map(self.squares, line, line[1:])), {0: self.CROSS, **{d: self.BESIDE * (1 - (d - 1) / self.LANE) for d in range(1, self.LANE + 1)}})
        for c, v in own.items():
            self.taken[c] = self.taken.get(c, 0) + (-v if back else v)

    def along(self, p, q):
        """what the straight line from p to q costs"""
        n = int(math.dist(p, q) / self.CELL * 2) + 1
        cells = (self.cell(p[0] + (q[0] - p[0]) * (i + .5) / n, p[1] + (q[1] - p[1]) * (i + .5) / n) for i in range(n))
        return sum(1 + self.fixed.get(c, 0) + self.taken.get(c, 0) for c in cells) * math.dist(p, q) / n / self.CELL

    def way(self, p, q):
        """[p, corner, ..., q]: the cheapest line, with as few corners as possible"""
        a, b, fixed, taken = self.cell(*p), self.cell(*q), self.fixed, self.taken
        best, back, todo, done = {a: 0}, {}, [(0, a)], set()
        while todo:
            c = heapq.heappop(todo)[1]
            if c == b:
                break
            if c in done:
                continue
            done.add(c)
            for x, y, m in ((1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.4142), (1, -1, 1.4142), (-1, 1, 1.4142), (-1, -1, 1.4142)):
                d = c[0] + x, c[1] + y
                g = best[c] + m * (1 + fixed.get(d, 0) + taken.get(d, 0))
                if g < best.get(d, math.inf):
                    best[d], back[d] = g, c
                    u, v = abs(d[0] - b[0]), abs(d[1] - b[1])
                    heapq.heappush(todo, (g + max(u, v) + .4142 * min(u, v), d))
        l = [b]
        while l[-1] != a:
            l.append(back[l[-1]])
        l = [p, *(((i + .5) * self.CELL, (j + .5) * self.CELL) for i, j in l[-2:0:-1]), q]
        paid = [0]
        for u, v in zip(l, l[1:]):
            paid.append(paid[-1] + self.along(u, v))
        out, i = [p], 0
        while i < len(l) - 1:
            j = next(j for j in range(min(len(l) - 1, i + 160), i, -1) if j == i + 1 or self.along(l[i], l[j]) <= (paid[j] - paid[i]) * 1.02 + .6)
            out.append(l[j])
            i = j
        return out

    def lanes(self, ends, rounds=3, seed=ORDER):
        """[(p, q), ...] -> their lines. The first ones do not know yet where the others go, so all of them are drawn several times"""
        out, order = {}, sorted(range(len(ends)), key=lambda i: math.dist(*ends[i]))
        random.Random(seed).shuffle(order)
        for _ in range(rounds):
            old = dict(out)
            for i in order:
                if i in out:
                    self.take(out[i], back=True)
                out[i] = self.way(*ends[i])
                self.take(out[i])
            if out == old:
                break
        return [out[i] for i in range(len(ends))]


def between(roads, ways, more, twins, regions, areas, shapes):
    """The dashed lines from region to region, from exit to exit: [{at: [area, area], way: [x, y, ...], one: only in this direction}, ...]. roads: [region, region, x, y, x, y], as good as the marks at the edge of the game's own maps can say it;
    ways: those of travel.py, which know where one really walks out; more: [(area, area, only in this direction, gets its lane last), ...] that no map of the game shows; twins: {area: the one that is drawn for it}"""
    known, by, out = {}, {}, []
    there = {tuple(twins.get(a.replace("*", ""), a.replace("*", "")) for a in w[:2]) for w in ways}

    def loops(a):
        return known.setdefault(a, _loops(areas[a], shapes))

    def at_edge(a, x, y):  # an exit inside the outline stays: the map covers the rest of the line
        return [round(q, 1) for q in reach(loops(a), x, y)[1:]]

    def door(a, x=None, y=None, *_):
        e = areas[a]
        return None if x is None else at_edge(a, e["x"] + x - e["layers"][0]["x0"], e["y"] + y - e["layers"][0]["z0"])

    def closest(rooms, x, y):  # no exit known: the outline closest to the mark
        m, a = min((reach(loops(a), x, y), a) for a in rooms if not areas[a].get("nomap"))
        return a, m[1:]

    def middle(a):
        return areas[a]["x"] + areas[a]["layers"][0]["w"] / 2, areas[a]["y"] + areas[a]["layers"][0]["h"] / 2

    def spot(a, *at):
        if areas[a].get("way") and (not at or at[0] is None):  # a room of the Great Crystal: its waystone stands in the middle
            return [round(q, 1) for q in middle(a)]
        return door(a, *at)

    for f, t, kind, *at in ways:
        f, t = f.replace("*", ""), t.replace("*", "")
        r, s = (areas.get(a, {}).get("region") for a in (f, t))
        if r is not None and s is not None and r != s and kind != "story":
            by.setdefault((min(r, s), max(r, s)), {}).setdefault((f, t) if r < s else (t, f), {}).setdefault(r < s, spot(f, *at[:2]))
    for pair in dict.fromkeys((min(r[:2]), max(r[:2])) for r in roads):
        marks = [r[2:] if r[0] < r[1] else r[4:] + r[2:4] for r in roads if {*r[:2]} == {*pair}]
        doors = by.get(pair, {})
        if not any(p for d in doors.values() for p in d.values()):  # nothing but the marks
            for m in marks:
                (a, p), (b, q) = (closest(regions[r]["rooms"], *m[i:i + 2]) for i, r in ((0, pair[0]), (2, pair[1])))
                out.append((a, b, p, q, False, False))
            continue
        both = {a for ab, d in doors.items() if len(d) > 1 for a in ab}
        for (a, b), d in doors.items():
            if len(d) < 2 and both & {a, b}:  # only leads out of a place that has a way in both directions already
                continue
            p, q = d.get(True), d.get(False)
            m = min(marks, key=lambda m: (math.dist(m[:2], p) if p else reach(loops(a), *m[:2])[0]) + (math.dist(m[2:], q) if q else reach(loops(b), *m[2:])[0]))
            p = p or next((e[True] for (c, _), e in doors.items() if c == a and e.get(True)), None) or closest([a], *m[:2])[1]
            q = q or next((e[False] for (_, c), e in doors.items() if c == b and e.get(False)), None) or closest([b], *m[2:])[1]
            out.append((a, b, p, q, (b, a) not in there, False) if True in d else (b, a, q, p, (a, b) not in there, False))
    for a, b, one, last in more:
        at = [next((spot(f, *w[3:5]) for w in ways if w[0] == f and w[1] == t and len(w) > 4 and w[3] is not None), None) for f, t in ((a, b), (b, a))]
        p = at[0] or closest([a], *(at[1] or middle(b)))[1]
        out.append((a, b, p, at[1] or closest([b], *p)[1], one, last))
    ground = Ground([loops(a) for r in regions for a in r["rooms"]], [(l[2:4], l[4:6]) for r in regions for l in r["links"]])
    done = []
    out.sort(key=lambda o: o[5])
    lanes = ground.lanes([(tuple(o[2]), tuple(o[3])) for o in out if not o[5]])
    lanes += [ground.way(tuple(o[2]), tuple(o[3])) for o in out if o[5]]  # between all the others
    for (a, b, _, _, one, _), l in zip(out, lanes):
        for c in (a, b):  # without the parts inside of the two areas: from where it leaves the area for the last time
            for i in range(len(l) - 2, -1, -1):
                at = [v for u, v in crossings(loops(c), l[i], l[i + 1]) if -.01 <= v <= 1]
                if at:
                    l = [tuple(l[i][k] + (l[i + 1][k] - l[i][k]) * max(at) for k in (0, 1)), *l[i + 1:]]
                    break
            l = l[::-1]
        if sum(map(math.dist, l, l[1:])) > 1:
            done.append(dict(at=[a, b], way=[round(x, 1) for p in l for x in p], **({"one": True} if one else {})))
    return done
