"""Draws the app's icon, the same gold star as in its window, in all sizes Windows wants: python tools/icon.py <file.ico>"""
import os, struct, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app"))
from tim2 import png

STAR = [(16, 2), (21, 11), (30, 16), (21, 21), (16, 30), (11, 21), (2, 16), (11, 11)]
GOLD, RIM = (0xD9, 0xB3, 0x6C), (0x2A, 0x21, 0x10)


def cover(shape, size, fine=8):
    """how much of each pixel lies inside the shape, 0 to 1: every pixel has lines across it, measured exactly from side to side"""
    k, out = size / 32, []
    for y in range(size):
        row = [0.0] * size
        for j in range(fine):
            at = y + (j + .5) / fine
            ends = sorted((x1 + (at / k - y1) * (x2 - x1) / (y2 - y1)) * k for (x1, y1), (x2, y2) in zip(shape, shape[1:] + shape[:1]) if (y1 <= at / k) != (y2 <= at / k))
            for a, b in zip(ends[::2], ends[1::2]):
                for x in range(max(0, int(a)), min(size, int(b) + 1)):
                    row[x] += max(0, min(b, x + 1) - max(a, x)) / fine
        out.append(row)
    return out


def star(size):
    """-> rows of red, green, blue, alpha"""
    grow = lambda f: [(16 + (x - 16) * f, 16 + (y - 16) * f) for x, y in STAR]
    whole, inner = cover(grow(1.1), size), cover(grow(.94), size)
    mix = lambda i, w: tuple(round(g * i / w + r * (1 - i / w)) for g, r in zip(GOLD, RIM)) + (round(255 * min(1, w)),) if w else (0, 0, 0, 0)
    return [[mix(min(i, w), w) for i, w in zip(a, b)] for a, b in zip(inner, whole)]


def ico(sizes=(16, 20, 24, 32, 40, 48, 64, 256)):
    head, body = struct.pack("<3H", 0, 1, len(sizes)), b""
    for n in sizes:
        rows = star(n)
        if n == 256:
            d = png(n, n, [b"".join(map(bytes, r)) for r in rows])
        else:
            d = struct.pack("<IiiHHIIiiII", 40, n, 2 * n, 1, 32, 0, 0, 0, 0, 0, 0) + b"".join(bytes((b, g, r, a)) for row in reversed(rows) for r, g, b, a in row) + bytes((n + 31) // 32 * 4 * n)
        head += struct.pack("<4B2H2I", n % 256, n % 256, 0, 0, 1, 32, len(d), 6 + 16 * len(sizes) + len(body))
        body += d
    return head + body


if __name__ == "__main__":
    with open(sys.argv[1], "wb") as f:
        f.write(ico())
