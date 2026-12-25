"""What the player points at in the game: the item that is highlighted in a menu, the enemy that is targeted, and whether the button
to look it up is pressed. Like everything else it is only read from the running game, nothing is written or pressed there."""
import ctypes, struct, time
import live

PADS, HELD = 0x01E201E8, 0x43C  # the game's own list of controllers; in each of them 16 bytes, 1 while a button is held
KINDS = {0x01B92678, 0x01B926B8, 0x01B92638}  # what such a controller begins with: Xbox, PlayStation, any other
BUTTONS = ["Square", "Cross", "Circle", "Triangle", "L1", "R1", "L2", "R2", "Select", "Start", "L3", "R3", "Up", "Right", "Down", "Left"]
# the keys of the keyboard, by the names the page uses for them. Only the ones the player has chosen are ever looked at
KEYS = {**{"F%d" % n: 0x6F + n for n in range(1, 25)}, "Insert": 0x2D, "Delete": 0x2E, "Home": 0x24, "End": 0x23, "PageUp": 0x21, "PageDown": 0x22, "Pause": 0x13, "ScrollLock": 0x91, "CapsLock": 0x14,
        "ArrowUp": 0x26, "ArrowDown": 0x28, "ArrowLeft": 0x25, "ArrowRight": 0x27, "Ctrl": 0x11, "Shift": 0x10, "Alt": 0x12}
TYPING = {**{c: ord(c) for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"}, **{"Num%d" % n: 0x60 + n for n in range(10)}, "NumMultiply": 0x6A, "NumAdd": 0x6B, "NumSubtract": 0x6D, "NumDecimal": 0x6E, "NumDivide": 0x6F,
          "Space": 0x20, "Tab": 0x09, "Enter": 0x0D, "Backspace": 0x08}

FOCUS = 0x01F6EBC0             # the part of a menu that takes the input right now
SHOP_LIST, SLOTS = 0x0044E140, 0x002DF360  # which code runs a part of a menu tells what it is: the wares of a shop, what a character wears
LISTS = {0x004451E0, 0x00444DD0, 0x002DDFE0, 0x00444B90, 0x00444AC0}  # everything else that lists items, magicks and technicks
WORN = 0x01F7AC30

user32 = ctypes.WinDLL("user32")
fits = lambda p: 0x10000 < p < 0x7FFFFFFFFFFF


def pointer(g, at, absolute=True):
    p, = struct.unpack("<Q", g.read(at, 8, absolute=absolute))
    return p if fits(p) else 0


def held(g):
    """the names of the buttons that are held on any controller the game knows"""
    out, end = set(), g.base + PADS
    try:
        at = pointer(g, PADS, False)
        for _ in range(16):
            if not at or at == end:
                break
            if pointer(g, at - 8) - g.base in KINDS:
                out.update(BUTTONS[i] for i, b in enumerate(g.read(at - 8 + HELD, 16, absolute=True)) if b == 1)
            at = pointer(g, at)
    except OSError:
        pass
    return out


def parts(combination):
    """'L1+R1' -> {'L1', 'R1'}"""
    return set(filter(None, (combination or "").split("+")))


def in_front(g):
    """is the game the window one is typing in?"""
    pid = ctypes.c_ulong()
    user32.GetWindowThreadProcessId(ctypes.c_void_p(user32.GetForegroundWindow()), ctypes.byref(pid))
    return pid.value == g.pid


def keys_down(g, combination):
    """are all keys of the combination held? Keys for typing only count in the game, unless Ctrl or Alt goes with them"""
    keys = parts(combination)
    if not keys or not all(k in KEYS or k in TYPING for k in keys) or not all(user32.GetAsyncKeyState(KEYS.get(k) or TYPING[k]) & 0x8000 for k in keys):
        return False
    return not keys & TYPING.keys() or bool(keys & {"Ctrl", "Alt"}) or in_front(g)


def record(g, seconds=15, look=None, sleep=time.sleep, stop=lambda: False):
    """waits for buttons of the controller: all that are held together, until they are let go. [] when none was pressed in time"""
    look, seen, end = look or held, [], time.time() + seconds
    before = look(g)  # what is held already does not count until it is let go
    while time.time() < end and not stop():
        now = look(g)
        before &= now
        seen += [b for b in BUTTONS if b in now - before and b not in seen]
        if seen and not now - before:
            break
        sleep(.02)
    return seen


def seconds(n):
    """how long the button has to be held, as the player set it"""
    return min(max(n, 0), 10) if isinstance(n, (int, float)) else 0


def line(g, box):
    """which line of a list is highlighted"""
    top, row = struct.unpack("<2h", g.read(box + 0xF2, 4, absolute=True))
    wide, col, more = struct.unpack("<Bbb", g.read(box + 0xEC, 3, absolute=True))  # columns, then two parts of the place in the line
    return (top + row) * wide + col + more


def highlighted(g, known):
    """the item, magick or technick that is highlighted in a menu, or None. known: the numbers of all there are"""
    try:
        at = pointer(g, FOCUS, False)
        for _ in range(7):  # the highlighted part itself, or one that it belongs to
            if not at:
                return None
            for o in (at, pointer(g, at + 0xD8)):  # a list knows its owner in the same place where the owner knows its list
                kind = pointer(g, o) - g.base if o else 0
                if kind == SLOTS:
                    box, first = pointer(g, o + 0x170), pointer(g, WORN, False) + 0xD48
                elif kind == SHOP_LIST:
                    box, first = pointer(g, o + 0xD8), pointer(g, pointer(g, o + 0xC0) + 0xC8)
                elif kind in LISTS:
                    box, first = pointer(g, o + 0xD8), pointer(g, o + 0xE0)
                else:
                    continue
                n = line(g, box) if box and first else -1
                if not 0 <= n < 2000:
                    return None
                i = "%04X" % struct.unpack("<H", g.read(first + n * 0x20 + 8, 2, absolute=True))
                return i if i in known else None
            at = pointer(g, at + 0x10)
    except (OSError, struct.error):
        pass
    return None


def targeted(g):
    """(number of the area, which enemy of it) or None"""
    try:
        if not struct.unpack("<I", g.read(live.TARGET, 4))[0]:
            return None
        e = next((e for e in live.near(g) if e["target"]), None)
        return e and (live.area(g), e["u"])
    except (OSError, struct.error):
        return None


class Asker:
    """decides when to show something. n grows with every wish, so that the page can tell a new one"""
    REST = .3  # so long something has to stay highlighted before it is shown without a button
    OVER = dict(item=1.5, foe=10)  # so long after the menu was closed, or the enemy is gone, the page from before may come back

    def __init__(self, known):
        self.known, self.n, self.wish = known, 0, {}
        self.quiet = False  # while the player is choosing other buttons
        self.forget()

    def forget(self):
        self.down, self.item, self.foe, self.newer, self.since, self.told, self.mark = True, None, None, "item", 0, None, 0
        self.shown, self.gone, self.start = None, 0, None

    def look(self, g, want, now):
        """want: the settings of the player -> True when there is something new to show"""
        pad = parts(want.get("lookButton", "L2"))
        press = not self.quiet and (bool(pad) and pad <= held(g) or keys_down(g, want.get("lookKey", "")))
        self.start = (self.start or now) if press else None
        item, mark = highlighted(g, self.known), struct.unpack("<I", g.read(live.TARGET, 4))[0]
        if item != self.item:
            self.item, self.since, self.newer = item, now, "item"
        if mark != self.mark:
            self.mark, self.foe = mark, targeted(g)
            self.since, self.newer = now, "foe"
        elif mark and not self.foe:
            self.foe = targeted(g)
        def pick(foe, item):
            return ("foe", foe) if foe and (self.newer == "foe" or not item) else ("item", item) if item else ("", None)
        what = pick(self.foe, item)
        mine = pick(self.foe if want.get("lookFoe", True) else None, item if want.get("lookItem", True) else None)  # what the button is for
        long = {k: seconds(want.get(s)) for k, s in (("foe", "holdFoe"), ("item", "holdItem"))}
        pressed = press and not self.down and now - self.start >= long.get(mine[0], max(long.values()))
        self.down = press and (self.down or pressed)
        if pressed and mine[0]:
            what = mine
        elif pressed and what[0]:  # the player does not want the button to show this
            pressed = False
        alone = now - self.since >= self.REST and what[1] and what != self.told and want.get("followItem" if what[0] == "item" else "followFoe")
        if what[0] or not self.shown:
            self.gone = now
        elif not pressed and now - self.gone >= self.OVER[self.shown]:  # nothing is highlighted or targeted any more
            self.shown, self.told, self.n, self.wish = None, None, self.n + 1, dict(kind="over", pressed=False)
            return True
        if not pressed and not alone:
            return False
        self.shown = what[0] or None
        self.told, self.n = what, self.n + 1
        self.wish = dict(kind=what[0], pressed=pressed, **(dict(id=what[1]) if what[0] == "item" else dict(area=self.foe[0], u=self.foe[1]) if what[0] else {}))
        return True
