"""The pictures and texts the app takes from the player's own copy of the game, so that none of them have to come with the app.
They are made once, at the first start, and only read from the game's archive. What they show was found by eye; every place on a sheet is in pixels.

  python app/pictures.py <game folder> <folder for the pictures>"""
import json, os
import tim2
import ff12text as t
import gamedata as gd
from vbf import VBF

EDITION = 1  # goes up when a new version of the app needs other pictures: then they are made again
MENU = "ps2data/image/ff12/myoshiok/us/tm2_menu/"
SHEETS = "ps2data/image/ff12/myoshiok/us/packfiles/tex2pack_ys.bin"
TEXTS = "ps2data/image/ff12/test_battle/us/binaryfile/"
WHOLE = dict(world0="w_main0", world1="w_main1", world2="w_main2", world3="w_main3", licenses="lic_8_c", party="shop_8_c", parchment="locaback_c")

ELEMENT_AT = [(252, 387, 37, 42), (300, 387, 38, 43), (350, 387, 36, 43), (397, 389, 39, 38), (257, 436, 29, 44), (302, 437, 38, 42), (351, 438, 34, 41), (396, 441, 40, 35)]
STATUS_AT = {"Reflect": (516, 265, 45, 44), "Disease": (580, 260, 48, 54), "Bravery": (644, 264, 46, 47), "Faith": (706, 264, 48, 47), "Bubble": (767, 265, 47, 44), "Float": (829, 264, 50, 46), "Sleep": (893, 263, 51, 48),
             "Confuse": (517, 327, 38, 47), "Stop": (570, 327, 48, 48), "Protect": (633, 328, 41, 46), "Invisible": (687, 329, 42, 45), "Oil": (750, 326, 34, 49), "Silence": (798, 330, 50, 44), "Reverse": (863, 324, 42, 54), "Libra": (917, 328, 48, 46),
             "Sap": (517, 396, 43, 42), "Regen": (575, 393, 43, 41), "Berserk": (632, 389, 39, 52), "Lure": (686, 393, 48, 46), "KO": (746, 392, 44, 46), "Poison": (807, 391, 38, 47), "Haste": (859, 388, 48, 51),
             "X-Zone": (519, 454, 38, 48), "Shell": (572, 455, 46, 48), "Stone": (634, 455, 43, 50), "Blind": (693, 455, 46, 48), "Immobilize": (754, 457, 45, 44), "Disable": (813, 456, 47, 47), "Slow": (870, 453, 49, 51)}
STATUS_AT.update(Petrify=STATUS_AT["Stone"], Doom=STATUS_AT["KO"])  # the game shows a countdown next to these two


class Source:
    """the game's archive, and its sheets of small pictures, which several pictures share"""
    def __init__(self, folder):
        self.v, self.kept = VBF(os.path.join(folder, "FFXII_TZA.vbf")), {}

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.v.f.close()

    def sheet(self, at, size):
        """-> its width, its pixels, its palettes"""
        if at not in self.kept:
            self.kept["pack"] = self.kept.get("pack") or self.v.read(SHEETS)
            w, h, _, px, pal, _ = tim2.decode(self.kept["pack"], 0, at)
            assert (w, h) == size, "a sheet of small pictures moved"
            self.kept[at] = w, px, pal
        return self.kept[at]

    def menu(self, name):
        return self.v.read(MENU + name + ".tm2")


def icons(s):
    """the small icons in front of item names: 46 pixels each, 20 in a row, in the order of the equipment types"""
    w, px, pal = s.sheet(0x407F00, (1024, 512))
    return tim2.png(930, 184, [px[y * w:y * w + 930] for y in range(184)], pal[0], 3)


def faces(s):
    """the round faces of Vaan, Ashe, Fran, Balthier, Basch and Penelo without their black rim, 48 pixels each"""
    w, _, _, px, pal, _ = tim2.decode(s.menu("maru_c_2"))
    return tim2.png(288, 48, [b"".join(px[(y + j) * w + x:(y + j) * w + x + 48] for x, y in ((24, 24), (120, 24), (216, 24), (312, 24), (408, 24), (24, 120))) for j in range(48)], pal[0], 3)


def portraits(s):
    """the wide portraits of the party menu at half their size, 256 x 128 pixels each, in the same order as the round faces"""
    w, px, pal = s.sheet(0x1FEF40, (1024, 2048))
    solid = [c if c[3] > 200 else pal[0][px[0]] for c in pal[0]]

    def quarter(x, y):
        four = [solid[px[b * w + a]] for a, b in ((x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1))]
        return bytes((sum(c[k] for c in four) + 2) // 4 for k in range(3))
    return tim2.png(256 * 6, 128, [b"".join(quarter(n % 2 * 512 + x, n // 2 * 256 + y) for n in range(6) for x in range(0, 512, 2)) for y in range(0, 256, 2)], None, 2)


def onto(cell, sheet, colours, box, size=None, circle=False):
    """draw a part of a sheet into the middle of a cell, made smaller when a size is given, on request without its corners"""
    (w_, px), (x, y, w0, h0) = sheet, box
    w1, h1 = size or (w0, h0)
    for j in range(h1):
        for i in range(w1):
            spots = [colours[px[b * w_ + a]] for b in range(y + j * h0 // h1, max(y + j * h0 // h1 + 1, y + (j + 1) * h0 // h1)) for a in range(x + i * w0 // w1, max(x + i * w0 // w1 + 1, x + (i + 1) * w0 // w1))]
            solid = sum(c[3] for c in spots)
            if not solid or circle and (i + .5 - w1 / 2) ** 2 + (j + .5 - h1 / 2) ** 2 > (w1 / 2 - 2) ** 2:
                continue
            at, share = (j + (54 - h1) // 2) * 60 + i + (60 - w1) // 2, solid / len(spots) / 255
            old, left = cell[at], cell[at][3] / 255 * (1 - share)
            full = share + left
            cell[at] = tuple(round((sum(c[k] * c[3] for c in spots) / solid * share + old[k] * left) / full) for k in range(3)) + (round(full * 255),)


def kinds(s):
    """the squares of the game's own menus for every kind of action, 60 x 54 pixels each: attacks, attack magick, healing, buffs, hindering magick, technicks, items;
    then four on its empty square: Mist, concurrences, Espers called (the icon in front of their names) and what Espers did (the magicite)"""
    w, px, pal = s.sheet(0x407F00, (1024, 512))
    squares, brown, small = (w, px), pal[16], pal[0]
    w, px, pal = s.sheet(0x1FEF40, (1024, 2048))
    swirls, mist = (w, px), pal[0]
    empty, cells = (124, 358, 60, 54), []
    for part in ((0, 302, 60, 54), (528, 194, 46, 52), (480, 194, 46, 52), (0, 248, 46, 52), (48, 248, 46, 52), (432, 194, 46, 52), (248, 302, 60, 54), "mist", "chain", "esper", (496, 302, 60, 54)):
        cell = [(0, 0, 0, 0)] * 60 * 54
        onto(cell, squares, brown, empty if isinstance(part, str) else part)
        if part == "mist":
            onto(cell, swirls, mist, (394, 1664, 108, 122), (46, 48))
        elif part == "chain":
            onto(cell, swirls, mist, (258, 1664, 124, 126), (50, 50), True)
        elif part == "esper":
            onto(cell, squares, small, (782, 92, 46, 46))
        cells.append(cell)
    return tim2.png(60 * len(cells), 54, [b"".join(bytes(c) for cell in cells for c in cell[j * 60:j * 60 + 60]) for j in range(54)], None, 6)


def signs(s):
    """the signs the game's own maps put next to shops, 44 pixels each: weapons, armor, items, magicks, technicks, gambits and a person.
    They lie on one sheet, 64 apart and eight in a row, two and two sharing a palette: (which sign, its palette)"""
    w, h, _, px, pal, _ = tim2.decode(s.menu("loca_8_c"))
    assert (w, h, len(pal)) == (512, 512, 10), "the sheet with the map signs moved"
    return tim2.png(308, 44, [b"".join(bytes(pal[c][n]) for i, c in ((3, 3), (4, 4), (5, 4), (7, 5), (8, 6), (6, 5), (12, 8)) for n in px[(i // 8 * 56 + 6 + j) * w + i % 8 * 64 + 10:][:44]) for j in range(44)], None, 6)


def effects(s, statuses):
    """elements and status effects, a cell of 56 pixels each and ten in a row: first the elements, then the statuses by their number"""
    canvas = [bytearray(560 * 4) for _ in range(224)]
    for sheet, colour, cells in ((0x40, 72, dict(enumerate(ELEMENT_AT))), (0x170480, 32, {8 + statuses.index(n): p for n, p in STATUS_AT.items()})):
        w, px, pal = s.sheet(sheet, (1024, 512))
        for cell, (x, y, w0, h0) in cells.items():
            left, top = cell % 10 * 56 + (56 - w0) // 2, cell // 10 * 56 + (56 - h0) // 2
            for j in range(h0):
                canvas[top + j][left * 4:(left + w0) * 4] = b"".join(bytes(pal[colour][n]) for n in px[(y + j) * w + x:(y + j) * w + x + w0])
    return tim2.png(560, 224, [bytes(r) for r in canvas], None, 6)


def texts(v, items):
    """{id: what the game's menus say about it}"""
    d = {**t.st2e(v.read(TEXTS + "listhelp_eventitem.bin")), **t.st2e(v.read(TEXTS + "listhelp_daijinamono.bin"))}
    out = {c: x for c in items for x in [helptext(int(c, 16), d)] if x}
    actions = {**t.st2e(v.read(TEXTS + "listhelp_action.bin")), **t.st2e(v.read(TEXTS + "listhelp_targetchip.bin"))}
    return {**gd.help_lines(actions, items), **out}


def helptext(c, d):
    """about loot and key items"""
    n = 0x222E0 + c - 0x2000 if 0x2000 <= c < 0x2200 else 0x30D40 + c - 0x8000 if 0x8000 <= c < 0x8200 else 0
    return d.get(n, "").strip()


NAMES = [*WHOLE, "icons", "faces", "portraits", "kinds", "signs", "effects"]
KEPT = "made.json"  # the last file written: which edition this is, the game's folder, and its texts


def made(folder):
    """what was made there before, or None if it is of another edition or not complete"""
    try:
        with open(os.path.join(folder, KEPT), encoding="utf-8") as f:
            d = json.load(f)
        return d if d["edition"] == EDITION and all(os.path.isfile(os.path.join(folder, n + ".png")) for n in NAMES) else None
    except (OSError, ValueError, KeyError, TypeError):
        return None


def make(game, folder, base, step=lambda done, of: None):
    """makes them all. base: the app's own data, for the names of the status effects and the items"""
    os.makedirs(folder, exist_ok=True)

    def write(name, data):
        path = os.path.join(folder, name)
        with open(path + ".new", "wb") as f:
            f.write(data)
        os.replace(path + ".new", path)
    with Source(game) as s:
        draw = {**{n: lambda s, x=x: tim2.to_png(s.menu(x)) for n, x in WHOLE.items()}, "icons": icons, "faces": faces, "portraits": portraits, "kinds": kinds, "signs": signs, "effects": lambda s: effects(s, base["statuses"])}
        for i, n in enumerate(NAMES):
            step(i, len(NAMES))
            write(n + ".png", draw[n](s))
        d = dict(edition=EDITION, game=game, texts=texts(s.v, base["items"]))
    write(KEPT, json.dumps(d, ensure_ascii=False).encode())
    return d


if __name__ == "__main__":
    import sys, time
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "game.json"), encoding="utf-8") as f:
        BASE = json.load(f)
    at = time.time()
    make(sys.argv[1], sys.argv[2], BASE, lambda i, n: print("%.1f s  %s" % (time.time() - at, NAMES[i])))
    print("%.1f s  done" % (time.time() - at))
