"""Reads the running game's memory (read only - nothing is ever written to the game).

Addresses are for the current Steam version of FINAL FANTASY XII THE ZODIAC AGE and are the same ones
the Open World Randomizer's own tracker client uses."""
import ctypes, os, re, struct
from ctypes import wintypes

EXE = "FFXII_TZA.exe"
BUILT = 0x5DCA7FD7         # when this version of it was made, as Windows notes it in every program
SAVE = 0x02044480          # start of the save block, relative to the program
SAVE_LEN = 0xE200
SHOP_MENU = 0x02B89790     # points to the shop menu while one is open
# where the game keeps the address of each battle table it uses (numbered like the sections of battle_pack.bin)
TABLES = {"equipment": 0x02D9F0F8, "shops": 0x02D9F158, "licenses": 0x02D9F038, "prizes": 0x02D9F070, "bazaar": 0x02D9F058, "chances": 0x02D9F0C0}
CHAIN = 0x021A3158         # the level of the current chain (0-3), then how many enemies of a kind in a row
# places in the program that mods change to alter what enemies leave behind: (name, address, what stands there with the mod on)
PATCHES = [("stealAll", 0x002704A9, b"\xE9"), ("dropAll", 0x001F8208, b"\x85\xE4"), ("alwaysChain", 0x001F7F25, b"\x3B\xC0"),
           ("forge", 0x001E3910, b"\xE9")]  # The Insurgent's Forge decides about steals itself, by the usual chances: the first one is without effect then
SHADES = 0x00267130        # the part of the program that picks what Shades of Black casts
SHADES_LIST = re.compile(rb"\x48\x8b\x0d(.{4})\x48\x85\xc9", re.S)  # The Insurgent's Curated Shades: mov rcx,[where its own list is]; test rcx,rcx
STATE_PTR, PARTY_PTR = 0x01E5FFE0, 0x02D9F190
# The Open World Randomizer's script RandoTreasureBank.lua keeps one bit for every treasure there is, so that the game's map can leave out
# the opened ones. For that it sends the map's check of its icons to code of its own, and in that code stands where the list is.
ICON_CHECK, LIST_LEN = 0x002BFB91, 0x800
LIST_AT = re.compile(rb"\x25\xff\x3f\0\0(?:\x48\xc7\xc2(.{4})|\x48\xba(.{8})|\xba(.{4}))\x0f\xa3\x02", re.S)  # and eax,3FFF; mov rdx,list; bt [rdx],eax
GIL, CLOCK = SAVE - 0x1F8, SAVE - 0x1F0  # the clock counts the play time, 60 a second
INV_ITEMS, INV_EQUIP, INV_LOOT = 0x02097054, 0x020970D4, 0x0209741C
SOLD, WARES = 0x020980D4, 0x59C8  # how much of each loot the shops have bought (a byte each); from the party's address: a byte for each recipe of the bazaar, 1 bought, 2 on offer
KILLS = 0xB404             # in the save block: a byte for each kind of enemy, one more than how many were defeated (1: only seen)
COUNTED = 0xB84C           # in the save block: what the game counts for its trophies
TOTALS = [("attacks", 0, "H"), ("magicks", 2, "H"), ("technicks", 4, "H"), ("steals", 6, "H"), ("foes", 8, "H"), ("lp", 0x10, "I"), ("earned", 0x14, "I"), ("spent", 0x18, "I"), ("clan", 0x1C, "I")]
ACTORS, ACTOR = 0x01F6E688, 0xF50  # everybody in the area: where the list is (and 24 bytes later how many), and the size of each
DICE = 0x02D93870          # the random numbers: 624 of them (Mersenne Twister), then how many are used up
MIST = 0x021A2170          # the chain of Quickenings: how many so far (at 0x10) and the last one carried out (at 0x20)
THERE = 0x02DA3E60         # which treasures are there, for the last three areas: [area, a bit for each that is there, a bit for each that was decided]
TARGET = 0x01F7C2F0        # the number of the enemy that is targeted, 0 without one
ALWAYS = 0x00234454        # here the game asks whether a treasure is there; a mod that lets them always be there changes it
BITS_MAGICK, BITS_TECHNICK, BITS_KEY, BITS_ESPER = 0x0209781C, 0x02097828, 0x0209784C, 0x0209788C

k32 = ctypes.WinDLL("kernel32", use_last_error=True)
psapi = ctypes.WinDLL("psapi", use_last_error=True)
k32.OpenProcess.restype = wintypes.HANDLE
k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
k32.CloseHandle.argtypes = [wintypes.HANDLE]
k32.ReadProcessMemory.argtypes = [wintypes.HANDLE, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.POINTER(ctypes.c_size_t)]
k32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
k32.GetProcessTimes.argtypes = [wintypes.HANDLE] + [ctypes.POINTER(ctypes.c_ulonglong)] * 4
psapi.EnumProcessModulesEx.argtypes = [wintypes.HANDLE, ctypes.POINTER(ctypes.c_void_p), wintypes.DWORD, ctypes.POINTER(wintypes.DWORD), wintypes.DWORD]
psapi.GetModuleBaseNameW.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.LPWSTR, wintypes.DWORD]
PROCESS_QUERY_INFORMATION, PROCESS_VM_READ = 0x0400, 0x0010


class PROCESSENTRY32W(ctypes.Structure):
    _fields_ = [("dwSize", wintypes.DWORD), ("cntUsage", wintypes.DWORD), ("th32ProcessID", wintypes.DWORD), ("th32DefaultHeapID", ctypes.c_size_t),
                ("th32ModuleID", wintypes.DWORD), ("cntThreads", wintypes.DWORD), ("th32ParentProcessID", wintypes.DWORD), ("pcPriClassBase", ctypes.c_long),
                ("dwFlags", wintypes.DWORD), ("szExeFile", wintypes.WCHAR * 260)]


def find_process(name=EXE):
    snap = k32.CreateToolhelp32Snapshot(2, 0)
    e = PROCESSENTRY32W()
    e.dwSize = ctypes.sizeof(e)
    try:
        ok = k32.Process32FirstW(wintypes.HANDLE(snap), ctypes.byref(e))
        while ok:
            if e.szExeFile.lower() == name.lower():
                return e.th32ProcessID
            ok = k32.Process32NextW(wintypes.HANDLE(snap), ctypes.byref(e))
    finally:
        k32.CloseHandle(snap)
    return None


def known(g):
    """is it the version of the game the addresses are for? Windows keeps in every program when it was built. Yes, if that cannot be read"""
    try:
        at, = struct.unpack("<I", g.read(0x3C, 4))
        return at < 0x1000 and struct.unpack("<I", g.read(at + 8, 4))[0] == BUILT
    except (OSError, struct.error):
        return True


def folder(pid):
    """where the game with this process id is installed, or ''"""
    h = k32.OpenProcess(0x1000, False, pid)
    if not h:
        return ""
    name, size = ctypes.create_unicode_buffer(1024), wintypes.DWORD(1024)
    ok = k32.QueryFullProcessImageNameW(wintypes.HANDLE(h), 0, name, ctypes.byref(size))
    k32.CloseHandle(wintypes.HANDLE(h))
    p = os.path.dirname(os.path.dirname(name.value)) if ok else ""
    return p.replace("\\", "/") if p and os.path.isfile(os.path.join(p, "FFXII_TZA.vbf")) else ""


class Game:
    """One attached game process."""

    def __init__(self, pid, module=EXE):
        self.pid = pid
        self.h = k32.OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, False, pid)
        if not self.h:
            raise OSError("Windows did not allow reading the game (error %d)" % ctypes.get_last_error())
        mods, need = (ctypes.c_void_p * 1)(), wintypes.DWORD()
        if not psapi.EnumProcessModulesEx(self.h, mods, ctypes.sizeof(mods), ctypes.byref(need), 3):
            self.close()
            raise OSError("the game is still starting")
        self.base = mods[0]
        t = [ctypes.c_ulonglong() for _ in range(4)]
        self.started = t[0].value / 1e7 - 11644473600 if k32.GetProcessTimes(self.h, *map(ctypes.byref, t)) else 0  # like time.time()

    def close(self):
        if self.h:
            k32.CloseHandle(self.h)
            self.h = None

    def read(self, addr, size, absolute=False):
        buf, got = ctypes.create_string_buffer(size), ctypes.c_size_t()
        if not k32.ReadProcessMemory(self.h, (0 if absolute else self.base) + addr, buf, size, ctypes.byref(got)) or got.value != size:
            raise OSError("could not read game memory")
        return buf.raw


# ---------------------------------------------------------------- turning the save block into plain facts
HUNTS = [(0x9003 + i, i, t) for i, t in enumerate([70, 70, 90, 100, 90, 100, 100, 100, 100, 100, 100, 100, 90, 100, 100, 90, 50, 50, 100, 150, 150, 150, 150,
         50, 50, 90, 90, 90, 100, 100, 90, 150, 100, 90, 100, 100, 90, 110, 50, 130])] + [(0x902B, 40, 100), (0x902C, 41, 150), (0x902D, 42, 100), (0x902E, 43, 100), (0x9122, 44, 100)]
# (reward, offset, minimum value) - one byte each
AT_LEAST = [
    (0x9190, 0xA19, 2), (0x918E, 0xA3B, 2), (0x9060, 0xA27, 2), (0x9131, 0xA08, 2), (0x9191, 0xA21, 2), (0x918D, 0xA29, 2), (0x918F, 0xA2A, 2), (0x9192, 0xA20, 2),
    (0x9193, 0xA1F, 2), (0x9194, 0xA25, 2), (0x9195, 0xA1D, 2), (0x9196, 0xA1C, 2), (0x9197, 0xA22, 2), (0x9198, 0xA23, 2), (0x9199, 0xA1A, 2), (0x919A, 0xA24, 2),
    (0x919B, 0xA1B, 2), (0x916E, 0x68B, 11), (0x9081, 0x68B, 3), (0x908A, 0x686, 7), (0x916F, 0x680, 1), (0x9062, 0x4AE, 1), (0x9175, 0x6FD, 2), (0x9176, 0x6FD, 3),
    (0x908D, 0x6FD, 4), (0x9184, 0x5A6, 1), (0x906C, 0x5A6, 7), (0x9187, 0x416, 7), (0x9056, 0x40E, 6), (0x906A, 0x5B8, 6), (0x906E, 0x691, 1), (0x906F, 0x692, 1),
    (0x9057, 0x693, 1), (0x9070, 0x694, 1), (0x9059, 0x695, 1), (0x908F, 0x73D, 1),
    # the Great Cockatrices that ran away, and the moogles of the Salikawood
    (0x9063, 0x482, 1), (0x9064, 0x31A, 1), (0x9065, 0x484, 1), (0x9066, 0x485, 1), (0x9067, 0x486, 1), (0x9068, 0x487, 1), (0x9069, 0x4AD, 1), (0x90CA, 0x6B4, 1), (0x908E, 0x6B4, 3),
    # two things that lie on the ground once: a scrap of paper in the Ozmone Plain, and what is buried in the Henne Mines
    (0x906D, 0x30B, 1), (0x9120, 0x9D6, 10)]
# quest progress bytes live at 0x1064 + number
QUEST = [(0x916D, 130, 70), (0x9170, 53, 50), (0x9171, 53, 60), (0x9172, 133, 50), (0x9173, 133, 120), (0x9174, 137, 50), (0x9177, 141, 50), (0x9178, 138, 50),
         (0x9179, 149, 100), (0x917A, 163, 50), (0x917B, 162, 70), (0x917C, 162, 100), (0x917D, 165, 50), (0x917F, 158, 70), (0x9180, 136, 70), (0x9181, 148, 100),
         (0x9182, 148, 150), (0x9188, 59, 20), (0x9189, 57, 100), (0x918A, 57, 100), (0x918B, 57, 100)] + [(0x90F3 + i, 71, 170) for i in range(6)]
BITS = [(0x9002, 0xA42, 0), (0x905F, 0xA42, 1), (0x912D, 0xA42, 2), (0x912E, 0xA42, 3), (0x911F, 0xA42, 4), (0x9132, 0xA42, 6), (0x9150, 0xA42, 7), (0x9061, 0x14D8, 0),
        (0x9152, 0xDFFB, 0), (0x917E, 0xDFFB, 2), (0x9185, 0x423, 2), (0x9186, 0x423, 1), (0x9058, 0x409, 0)] + [(0x903B + i, 0x419, i) for i in range(8)] + [
        (0x9043, 0x41A, 0), (0x9044, 0x41A, 1), (0x9045, 0x41A, 3), (0x9046, 0x41A, 2), (0x9047, 0x41A, 4), (0x9048, 0x41A, 5), (0x9049, 0x41A, 6), (0x904A, 0x41A, 7),
        (0x904B, 0x41B, 0), (0x904C, 0x41B, 1), (0x904D, 0x41B, 2), (0x905A, 0x41B, 3)]
# urns with a map or a candle: from 0x90AF on, the number each one is remembered by
URNS = [33, None, 12, 8, 9, 11, 18, 15, 1, 2, 13, 14, 7, 16, 17, 4, 5, 19, 25, 24, 23, 0, 20, 22, 10, 6]
COUNTERS = [(0x902F, 12, 0x418), (0x904E, 4, 0x41C), (0x9134, 28, 0xDFF6), (0x9153, 24, 0xDFFC)]


BATTLES = [*range(0xA03, 0xA70), *range(0xC90, 0xCB0)]  # one byte for each boss, hunt mark and rare enemy: 1 waiting, 2 beaten


def done_checks(s, scenario, shuffled=True):
    """rewards already collected, as ids like '9026'. shuffled: the area scripts are the Randomizer's; they keep some notes of
    their own in 0xA42, where the original game counts the rats in the waterway."""
    out = set()
    u16 = lambda o: struct.unpack_from("<H", s, o)[0]
    out |= {r for r, i, t in HUNTS if s[0x1064 + 128 + i] >= t}
    out |= {r for r, o, t in AT_LEAST if s[o] >= t}
    out |= {r for r, q, t in QUEST if s[0x1064 + q] >= t}
    out |= {r for r, o, b in BITS if s[o] >> b & 1 and (shuffled or o != 0xA42)}
    for first, n, o in COUNTERS:
        out |= {first + i for i in range(n) if s[o] > i}
    out |= {0x9090 + i for i in range(31) if s[0xC90 + i] >= 2}
    out |= {0x90F9 + i for i in range(6) if s[0x725] > i + 1}
    out |= {0x90FF + i for i in range(31) if s[0xAF2 + i] >= 1}
    out |= {0x90AF + i for i, n in enumerate(URNS) if n is not None and s[0x14D4 + n // 8] >> n % 8 & 1}
    out |= {r for i, r in enumerate([*range(0x9123, 0x912C), 0x919C], 1) if s[0xDFFE] >= 10 * i}  # Trials: stages cleared
    if s[0x319] in (40, 50) or s[0x31A] >= 1:
        out.add(0x90B0)
    if s[0xA0F] >= 2 or s[0xA10] >= 2:
        out.add(0x90C9)
    if u16(0xDFF7) >= 0x3E8:
        out.add(0x912C)
    if u16(0xDFF4) >= 15:
        out.add(0x912F)
    if u16(0xDFF4) >= 0x13F:
        out.add(0x9130)
    if u16(0xDFF9) >= 0xD48:
        out.add(0x9151)
    if s[0xA0F] >= 2 and s[0xA10] >= 2:
        out.add(0x918C)
    if s[0x684] == 1 or s[0x681] == 1:
        out.add(0x9133)
    if s[0x683] == 1:
        out.add(0x9052)
    if not shuffled and s[0x6B4] >= 2:
        out.add(0x908E)
    if not shuffled and s[0xA27] >= 2:  # the story hands over Dalan's sword before the Leviathan
        out.add(0x905F)
    if scenario >= 6110:
        out |= {0x9000, 0x916B, 0x916C}
    return sorted("%04X" % x for x in out)


def bit_ids(raw, first):
    return ["%04X" % (first + i * 8 + b) for i, x in enumerate(raw) for b in range(8) if x >> b & 1]


def counts(raw, first):
    return {"%04X" % (first + i): c for i, c in enumerate(struct.unpack("<%dH" % (len(raw) // 2), raw)) if 0 < c <= 99}


def steady(a, b):
    """what two readings in a row agree on - a single one can catch the game halfway through loading a save"""
    if not a or not b or a["area"] != b["area"]:
        return None
    return dict(b, items={i: min(n, a["items"][i]) for i, n in b["items"].items() if i in a["items"]}, checks=[c for c in b["checks"] if c in a["checks"]],
                foes={i: min(n, a.get("foes", {})[i]) for i, n in b.get("foes", {}).items() if i in a.get("foes", {})}, beaten=[x for x in b["beaten"] if x in a["beaten"]], chests=[x for x in b["chests"] if x in a["chests"]],
                gil=min(a.get("gil", 0), b.get("gil", 0)), opened=b.get("opened") if a.get("opened") == b.get("opened") else None, shop=b["shop"] if a["shop"] == b["shop"] else None)


# quests that take a key item and leave no other trace: {key item: reward}
HANDED = {"8079": "9001", "807A": "905E", "8075": "911E", "80B4": "9183"}


def handed_over(a, b, c):
    """rewards for key items that were there in reading a and are gone in both b and c, without leaving the area in between"""
    if not (a and b and c) or not a["area"] == b["area"] == c["area"] or c["scenario"] < a["scenario"]:
        return []
    return [r for k, r in HANDED.items() if k in a["items"] and k not in b["items"] and k not in c["items"]]


def open_shop(g):
    """number of the shop whose menu is open right now, or None. While it is open the game keeps a pointer to the menu."""
    menu, = struct.unpack("<Q", g.read(SHOP_MENU, 8))
    if not 0x10000 < menu < 0x7FFFFFFFFFFF:
        return None
    try:
        return g.read(menu + 0xC0, 1, absolute=True)[0]
    except OSError:  # closed between the two readings
        return None


def opened(g):
    """the numbers of all opened treasures of the whole game (lines of the seed's treasureIcons.txt), or None without the script that keeps them"""
    try:
        call = g.read(ICON_CHECK, 5)
        if call[0] != 0xE8:
            return None
        m = LIST_AT.search(g.read(g.base + ICON_CHECK + 5 + struct.unpack("<i", call[1:])[0], 64, absolute=True))
        raw = m and g.read(int.from_bytes(m[1] or m[2] or m[3], "little"), LIST_LEN, absolute=True)
    except OSError:
        return None
    return [i * 8 + b for i, x in enumerate(raw) if x for b in range(8) if x >> b & 1] if raw else None


def table_addresses(g):
    """{table: address}, or None while the game has not loaded them"""
    at = {n: struct.unpack("<Q", g.read(p, 8))[0] for n, p in TABLES.items()}
    return at if all(0x10000 < a < 0x7FFFFFFFFFFF for a in at.values()) else None


def table(g, at):
    """the memory from a table's address on; how long the table is only becomes clear when it is decoded"""
    size = 0x40000
    while size >= 0x400:
        try:
            return g.read(at, size, absolute=True)
        except OSError:  # reaches past the end of what the game has there
            size //= 2
    raise OSError("could not read a battle table")


def loot(g):
    """what decides about the loot right now: the chain, and mods like the Bountiful Bundle"""
    try:
        level, count = struct.unpack("<2i", g.read(CHAIN, 8))
        out = dict(level=level, chain=count) if 0 <= level < 4 and 0 <= count < 100000 else {}
        out.update({name: True for name, at, code in PATCHES if g.read(at, len(code)) == code})
        if "forge" in out and out.pop("stealAll", None):
            out["blocked"] = True
        now = shades(g)
        if now is not None:
            out["shades"] = now
        return out
    except OSError:
        return {}


def shades(g):
    """what a mod lets Shades of Black cast: [[action, how likely it is in percent], ...]. Empty: something else changes it. None: it is as in the original game"""
    try:
        code = g.read(SHADES, 5)
        if code[0] != 0xE9:
            return None
        at = g.base + SHADES + 5 + struct.unpack("<i", code[1:])[0]
        m = SHADES_LIST.search(g.read(at, 0x70, absolute=True))
        if not m:
            return []
        first, = struct.unpack("<Q", g.read(at + m.end(1) + struct.unpack("<i", m[1])[0], 8, absolute=True))
        n, = struct.unpack("<I", g.read(first, 4, absolute=True))
        if not 0 < n <= 1000:
            return []
        odds, left = {}, 100.0
        for action, _, chance in struct.iter_unpack("<HHf", g.read(first + 4, n * 8, absolute=True)):
            chance = max(0.0, min(chance, left)) if chance == chance else 0.0  # one number from 0 to 100 decides: what goes beyond that never comes
            left -= chance
            if chance:
                odds[action] = odds.get(action, 0) + chance
        return [[i, round(c, 2)] for i, c in sorted(odds.items())]
    except OSError:
        return []


def play_time(g):
    """in seconds"""
    return struct.unpack("<I", g.read(CLOCK, 4))[0] // 60


def area(g):
    return struct.unpack("<I", g.read(SAVE + 0x1044, 4))[0]


def bag(g):
    """(the things that come out of treasures: {item: how many}, the gil)"""
    out = counts(g.read(INV_ITEMS, 0x40 * 2), 0)
    out.update(counts(g.read(INV_EQUIP, 0x1A4 * 2), 0x1000))
    out.update(counts(g.read(INV_LOOT, 0x200 * 2), 0x2000))
    return out, struct.unpack("<I", g.read(GIL, 4))[0]


def opening(g):
    """the play time during the first scene of a new game, before the story counts; None at any other time"""
    scenario, = struct.unpack("<H", g.read(SAVE, 2))
    here, t = area(g), play_time(g)
    return t if 12 < here < 0xFFFF and here != 274 and scenario < 45 and 0 < t < 3600 else None


CHARACTER, MEMBERS = 0x1C8, 0x5A48  # size of a character's record (they start 8 bytes after the address), and where the list of the party is
LEARNED, BOARDS = 0x194, 0x1C3      # in a record: one bit for each licence, and the first and second licence board (255 = none yet)


def party(g):
    """who is in the party, reserves included: number (Vaan, Ashe, Fran, Balthier, Basch, Penelo), licence boards and learned licences"""
    at, = struct.unpack("<Q", g.read(PARTY_PTR, 8))
    if not 0x10000 < at < 0x7FFFFFFFFFFF:
        return []
    out = []
    try:
        for c in sorted(set(g.read(at + MEMBERS, 18, absolute=True)[::2])):
            if c < 6:
                r = g.read(at + 8 + c * CHARACTER, CHARACTER, absolute=True)
                if r[4] == c:
                    out.append(dict(c=c, boards=[b for b in r[BOARDS:BOARDS + 2] if b < 12], learned=[i for i in range(361) if r[LEARNED + i // 8] >> i % 8 & 1]))
    except OSError:  # another version of the game
        return []
    return out


def standing(g):
    """{character: are they still on their feet?} for everybody in the party, the reserves too. If nobody is, it is Game Over"""
    at, = struct.unpack("<Q", g.read(PARTY_PTR, 8))
    if not 0x10000 < at < 0x7FFFFFFFFFFF:
        return {}
    who = sorted({c for c in g.read(at + MEMBERS, 18, absolute=True)[::2] if c < 6})
    hp = {c: struct.unpack_from("<2I", g.read(at + 8 + c * CHARACTER + 0x48, 4, absolute=True) + g.read(at + 8 + c * CHARACTER + 0x24, 4, absolute=True)) for c in who}
    return {c: now > 0 for c, (now, most) in hp.items() if most}


def mist(g):
    """(how many Quickenings the chain has so far, the number of the last one)"""
    raw = g.read(MIST + 0x10, 0x12)
    return struct.unpack_from("<I", raw)[0], struct.unpack_from("<H", raw, 0x10)[0]


def armlets(g):
    """who wears a Diamond Armlet"""
    at, = struct.unpack("<Q", g.read(PARTY_PTR, 8))
    if not 0x10000 < at < 0x7FFFFFFFFFFF:
        return []
    r = [g.read(at + 8 + c * CHARACTER, 0x80, absolute=True) for c in range(6)]
    return [c for c in range(6) if (r[c][0x6B] | r[c][0x7B]) & 2]


def totals(g):
    """what the game has counted since the start of this save"""
    raw = g.read(SAVE + COUNTED, 0x20)
    return {k: struct.unpack_from("<" + t, raw, o)[0] for k, o, t in TOTALS}


def fighters(g):
    """where the records of the player's side are: [(character, address)]"""
    first, = struct.unpack("<Q", g.read(ACTORS, 8))
    n, = struct.unpack("<I", g.read(ACTORS + 24, 4))
    if not 0x10000 < first < 0x7FFFFFFFFFFF or n > 256:
        return []
    out = []
    for at in range(first, first + n * ACTOR, ACTOR):
        who, = struct.unpack("<Q", g.read(at + 0x698, 8, absolute=True))
        if 0x10000 < who < 0x7FFFFFFFFFFF:
            c, side = g.read(who + 4, 2, absolute=True)
            if side == 0 and c < 0x28:
                out.append((c, at))
    return out


def near(g):
    """the enemies of the area, the closest first: which one of the area it is (u), the three items that can be stolen (common, uncommon,
    rare; None: none), whether something was stolen from it already, and whether it is the one that is targeted"""
    first, = struct.unpack("<Q", g.read(ACTORS, 8))
    n, = struct.unpack("<I", g.read(ACTORS + 24, 4))
    if not 0x10000 < first < 0x7FFFFFFFFFFF or not 0 < n <= 256:
        return []
    target, = struct.unpack("<I", g.read(TARGET, 4))
    raw, me, out = g.read(first, n * ACTOR, absolute=True), None, []
    link = lambda o: struct.unpack_from("<Q", raw, o)[0]
    for o in range(0, n * ACTOR, ACTOR):
        if not 0x10000 < link(o + 0x698) < 0x7FFFFFFFFFFF:
            continue
        try:  # each on its own, as an enemy can disappear at any moment
            who = g.read(link(o + 0x698), 0x4C, absolute=True)
            at = struct.unpack("<3f", g.read(struct.unpack("<Q", g.read(link(o + 0x10) + 0xB8, 8, absolute=True))[0], 12, absolute=True))
            if who[5] == 0:
                me = me or at
            elif who[5] == 1 and struct.unpack_from("<I", who, 0x48)[0]:
                steals = struct.unpack("<3H", g.read(link(o + 0xE60) + 0x32, 6, absolute=True))
                left = g.read(link(o + 0x6A0) + 0x14, 1, absolute=True)[0]
                out.append((at, dict(u=who[4], steals=[None if i == 0xFFFF else "%04X" % i for i in steals], target=target != 0 and struct.unpack_from("<I", raw, o + 8)[0] == target,
                                     done=any(i != 0xFFFF and not left >> k & 1 for k, i in enumerate(steals)))))
        except OSError:
            pass
    x, _, z = me or (0, 0, 0)
    return [e for _, e in sorted(out, key=lambda e: (not e[1]["target"], (e[0][0] - x) ** 2 + (e[0][2] - z) ** 2))]


def action(g, at):
    """(the number of the action somebody carries out, how far it is: it has happened from step 10 on)"""
    raw = g.read(at + 0x6B4, 0x62, absolute=True)
    return struct.unpack_from("<H", raw, 0x60)[0], raw[0]


def dice(g):
    """(the 624 random numbers, how many of them are used up)"""
    *state, used = struct.unpack("<625I", g.read(DICE, 2500))
    return state, used


def treasures_there(g):
    """{area number: (a bit for each treasure that is there, a bit for each that was decided)}"""
    raw = struct.unpack("<9I", g.read(THERE, 36))
    return {raw[i]: raw[i + 1:i + 3] for i in (0, 3, 6) if raw[i] not in (0, 0xFFFFFFFF)}


def always_there(g):
    """does a mod let every treasure be there?"""
    try:
        code = g.read(ALWAYS, 5)
    except OSError:
        return False
    return code[0] == 0xE8 and code != b"\xe8\x57\x38\xf1\xff"


def wares(g):
    """the bazaar: (recipes that were bought, recipes on offer)"""
    at, = struct.unpack("<Q", g.read(PARTY_PTR, 8))
    if not 0x10000 < at < 0x7FFFFFFFFFFF:
        return [], []
    try:
        raw = g.read(at + WARES, 128, absolute=True)
    except OSError:
        return [], []
    return [i for i, x in enumerate(raw) if x & 1], [i for i, x in enumerate(raw) if x & 2]


def snapshot(g, shuffled=True):
    """Everything the tracker needs, or None while no save is loaded."""
    s = g.read(SAVE, SAVE_LEN)
    scenario, = struct.unpack_from("<H", s, 0)
    area, = struct.unpack_from("<I", s, 0x1044)
    if not 12 < area < 0xFFFF or area == 274 or scenario < 45:
        return None
    inv, gil = bag(g)
    for addr, n, first in ((BITS_MAGICK, 11, 0x3000), (BITS_TECHNICK, 3, 0x4000), (BITS_KEY, 64, 0x8000), (BITS_ESPER, 2, 0xC012)):
        for i in bit_ids(g.read(addr, n), first):
            inv[i] = 1
    bought, offered = wares(g)
    return dict(area=area, scenario=scenario, gil=gil, stages={"9056": s[0x40E]}, time=play_time(g), foes={str(i): n - 1 for i, n in enumerate(s[KILLS:KILLS + 512]) if n > 1},
                sold={"%04X" % (0x2000 + i): n for i, n in enumerate(g.read(SOLD, 0x200)) if n}, bought=bought, offered=offered, rank=s[0x418], items=inv, chests=[f for f in range(256) if s[0x14B4 + f // 8] >> f % 8 & 1],
                checks=done_checks(s, scenario, shuffled), beaten=["%03X" % o for o in BATTLES if s[o] >= 2],
                hints=s[0xDFFD] + (5 if "808D" in inv else 0), victory=s[0xA2E] >= 2, shop=open_shop(g), party=party(g), opened=opened(g), loot=loot(g))
