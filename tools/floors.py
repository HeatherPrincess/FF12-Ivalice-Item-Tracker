"""The floors of the few areas that the game has no map of, from the ground that the game itself lets one walk on (map_ctrl/.../*.mpk).

A piece of ground is a list of points (x, height, z and a mark) and right after it a list of triangles of 32 bytes: the direction it faces,
its kind, its three points, its three neighbours and some flags. The upper bits of the kind tell the parts of a room apart."""
import math
import re
import struct

MARK = b"\x7f\x7f\x7f\xff"  # the fourth number of a point
# area -> (file, kinds of ground that belong to it, box they have to lie in). Bahamut is one round building: the Periphery is its outer ring, the
# Antechambers are the four halls in it, the Catwalk lies inside of the ring. The rooms of the laboratory are rooms of their own
RING = {0x1180000, 0x1200000, 0xF180000, 0xF180020}
AREAS = {
    "bhm_a01": ("bhm0101", RING, None),
    "bhm_a03": ("bhm0101", {0xFA00000}, (0, 0, 210, 256)), "bhm_a04": ("bhm0101", {0xFA00000}, (210, 0, 256, 256)),
    "bhm_a02": ("bhm0102", {0x1182000, 0x1202000, 0xF182000, 0xF182020, 0xF184020, 0xF186020}, None),
    "bhm_b01": ("bhm0104", {0x1206000, 0x1182000, 0x1188000, 0xF188000, 0x1208000, 0x1184000, 0x1204000, 0x120A000}, None),
    "dor_c03": ("dor0107", None, None), "dor_d02": ("dor0107", None, None), "dor_c15": ("dor0111", None, None), "dor_e15": ("dor0109", None, None), "rbl_j01": ("rbl0303", None, None),
}
SAME = {"grm_e02": "grm_b01", "grm_e07": "grm_b04", "grm_e09": "grm_e08", "grm_e12": "grm_e11"}  # the same room, once with and once without water


def _faces(d, o):
    if o + 32 > len(d):
        return False
    x, y, z = struct.unpack_from("<3f", d, o)
    return abs(x * x + y * y + z * z - 1) < .01


def pieces(d):
    """[(points, [(direction, kind, points, neighbours)])]"""
    seen = 0
    for m in re.finditer(re.escape(MARK), d):
        if m.end() % 16 or m.end() <= seen:
            continue
        s = q = m.end() - 16
        while q + 16 <= len(d):  # points, until the triangles begin
            if all(_faces(d, q + 32 * i) and max(struct.unpack_from("<3H", d, q + 32 * i + 16)) < (q - s) // 16 for i in range(2)):
                break
            if not all(abs(c) < 4000 for c in struct.unpack_from("<3f", d, q)):
                q = None
                break
            q += 16
        if q is None or q + 64 > len(d):
            continue
        points, faces, p = [struct.unpack_from("<3f", d, s + 16 * i) for i in range((q - s) // 16)], [], q
        while _faces(d, p):
            i = struct.unpack_from("<6H", d, p + 16)
            if max(i[:3]) >= len(points):
                break
            faces.append((struct.unpack_from("<3f", d, p), struct.unpack_from("<I", d, p + 12)[0], i[:3], i[3:]))
            p += 32
        yield points, faces
        seen = p


def _area(t):
    return abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2


def _thin(loop, far):
    """fewer corners: whatever lies closer than that to the straight line between two others goes"""
    def go(a, b):
        (x1, y1), (x2, y2), best = loop[a], loop[b % len(loop)], (far, None)
        n = math.hypot(x2 - x1, y2 - y1)
        for i in range(a + 1, b):
            x, y = loop[i]
            m = abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / n if n else math.hypot(x - x1, y - y1)
            if m > best[0]:
                best = (m, i)
        return go(a, best[1]) + go(best[1], b) if best[1] else [loop[a]]
    half = max(range(len(loop)), key=lambda i: math.dist(loop[i], loop[0]))
    return go(0, half) + go(half, len(loop)) if half else loop


CELL = 4  # so many dots per map unit
def outline(parts):
    """triangles that lie next to and over each other -> the loops around all of them together"""
    x0, y0 = min(p[0] for t in parts for p in t) - 1, min(p[1] for t in parts for p in t) - 1
    w, h = int((max(p[0] for t in parts for p in t) + 1 - x0) * CELL) + 1, int((max(p[1] for t in parts for p in t) + 1 - y0) * CELL) + 1
    on = bytearray(w * h)
    for t in parts:
        q = [((x - x0) * CELL, (y - y0) * CELL) for x, y in t]
        for y in range(max(0, int(min(p[1] for p in q))), min(h, int(max(p[1] for p in q)) + 2)):
            cut = []
            for (ax, ay), (bx, by) in ((q[0], q[1]), (q[1], q[2]), (q[2], q[0])):
                lo, hi = min(ay, by), max(ay, by)
                if hi < y - .5 or lo > y + .5:
                    continue
                for v in (max(lo, y - .5), min(hi, y + .5)):
                    cut.append(ax if by == ay else ax + (bx - ax) * (v - ay) / (by - ay))
                if by == ay:
                    cut.append(bx)
            if cut:
                a, b = max(0, math.ceil(min(cut) - .5)), min(w - 1, math.floor(max(cut) + .5))
                if b >= a:
                    on[y * w + a:y * w + b + 1] = b"\1" * (b - a + 1)
    at = lambda x, y: 0 <= x < w and 0 <= y < h and on[y * w + x]
    nxt = {}  # the sides of the dots at the rim, with the ground always on the right
    for y in range(h):
        for x in range(w):
            if on[y * w + x]:
                for no, a, b in ((not at(x, y - 1), (x, y), (x + 1, y)), (not at(x + 1, y), (x + 1, y), (x + 1, y + 1)), (not at(x, y + 1), (x + 1, y + 1), (x, y + 1)), (not at(x - 1, y), (x, y + 1), (x, y))):
                    if no:
                        nxt.setdefault(a, []).append(b)
    loops = []
    while nxt:
        a = next(iter(nxt))
        loop, b = [a], nxt[a].pop()
        if not nxt[a]:
            del nxt[a]
        while b != loop[0]:
            loop.append(b)
            c = nxt[b].pop()
            if not nxt[b]:
                del nxt[b]
            b = c
        size = abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(loop, loop[1:] + loop[:1]))) / 2 / CELL ** 2
        if size > 3:
            mid = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(loop, loop[1:] + loop[:1])]  # the middle of every side: no stairs along slanted walls
            loops.append([(x / CELL + x0 - .5 / CELL, y / CELL + y0 - .5 / CELL) for x, y in _thin(mid, .75)])
    return loops


def floor(read, a, spots=()):
    """-> (x, z, width, height, outline as in shapes.json) of an area without a map"""
    name, kinds, box = AREAS[a]
    points, faces = max(pieces(read(name)), key=lambda p: len(p[1]))
    flat = [[(points[i][0], points[i][2]) for i in f[2]] for f in faces]
    ok = {i for i, f in enumerate(faces) if f[0][1] > .6 and not f[1] & 2 and f[1] & 0x1F not in (0x13, 0x0B)}
    if kinds:
        ok = {i for i in ok if faces[i][1] & ~0x1F in kinds and (not box or all(box[0] <= x <= box[2] and box[1] <= z <= box[3] for x, z in flat[i]))}
    else:  # the biggest part that hangs together
        best = set()
        while ok:
            todo = [ok.pop()]
            part = set(todo)
            while todo:
                for j in faces[todo.pop()][3]:
                    if j in ok:
                        ok.remove(j)
                        part.add(j)
                        todo.append(j)
            best = max(best, part, key=lambda p: sum(_area(flat[i]) for i in p))
        ok = best
    loops = outline([flat[i] for i in ok if _area(flat[i]) > 0])
    x0, z0 = min(x for l in loops for x, _ in l), min(z for l in loops for _, z in l)
    out = []
    for l in loops:
        p = [(round((x - x0) * 20), round((z - z0) * 20)) for x, z in l]
        out.append(" ".join("%d %d" % (x - a, y - b) for (x, y), (a, b) in zip(p, [(0, 0)] + p)))
    return x0, z0, max(x for l in loops for x, _ in l) - x0, max(z for l in loops for _, z in l) - z0, ";".join(out)
