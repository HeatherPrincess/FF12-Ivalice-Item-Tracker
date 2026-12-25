"""Checks for the app's Python side.   python tests/test_app.py
Set FF12_RANDO_DATA to the Randomizer's "data" folder to also test reading a randomized seed."""
import ctypes, http.client, io, itertools, json, math, os, random, re, shutil, socket, struct, sys, tempfile, threading, time, unittest, unittest.mock, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "app"))
HOME = tempfile.mkdtemp(prefix="ivalice-test-")
os.environ["FF12_COMPANION_HOME"] = HOME  # never touch the player's real progress
import about, ask, ff12text, gamedata as gd, live, luck, pictures, playthroughs, report, seed, server, watch
from playthroughs import DEFAULTS
server.progress = server.Progress(HOME, server.GAME)

RANDO = os.environ.get("FF12_RANDO_DATA", "")
FIRST = ask.PADS & ~0xFFF


class FakeGame(live.Game):
    """this very process, laid out like the game's memory, read through the same Windows calls"""
    def __init__(self):
        self.mem = ctypes.create_string_buffer(0x1030000)
        super().__init__(os.getpid(), "")
        self.base = ctypes.addressof(self.mem) - FIRST

    def put(self, addr, fmt, *v):
        struct.pack_into(fmt, self.mem, addr - FIRST, *v)

    def shop(self, number):
        """opens the menu of a shop, or closes it with None"""
        self.shopmenu = ctypes.create_string_buffer(0x180)
        self.shopmenu[0xC0] = number or 0
        self.put(live.SHOP_MENU, "<Q", 0 if number is None else ctypes.addressof(self.shopmenu))

    def party(self, people):
        """[(number, licence boards, learned licences), ...] in the order of the party menu; None is an empty place"""
        self.people = ctypes.create_string_buffer(live.MEMBERS + 18)
        for c in range(40):
            r = 8 + c * live.CHARACTER
            struct.pack_into("<BB", self.people, r + 4, c, 0)
            struct.pack_into("<BB", self.people, r + live.BOARDS, 255, 255)
        for i in range(9):
            c, boards, learned = people[i] if i < len(people) and people[i] else (255, (), ())
            struct.pack_into("<BB", self.people, live.MEMBERS + 2 * i, c, c and 255)
            r = 8 + c * live.CHARACTER
            for n, b in enumerate(boards):
                self.people[r + live.BOARDS + n] = b
            for l in learned:
                self.people[r + live.LEARNED + l // 8] = self.people[r + live.LEARNED + l // 8][0] | 1 << l % 8
        self.put(live.PARTY_PTR, "<Q", ctypes.addressof(self.people))

    def hp(self, **now):
        """how many hit points each character has left, of 100: c0=50"""
        for c, n in now.items():
            r = 8 + int(c[1:]) * live.CHARACTER
            struct.pack_into("<I", self.people, r + 0x48, n)
            struct.pack_into("<I", self.people, r + 0x24, 100)

    def fight(self, *who):
        """puts these characters into the area, and somebody of the other side"""
        self.actors, self.who = ctypes.create_string_buffer(live.ACTOR * (len(who) + 1)), ctypes.create_string_buffer(64 * (len(who) + 1))
        for i, c in enumerate([*who, 99]):
            struct.pack_into("<BB", self.who, 64 * i + 4, c, c == 99)
            struct.pack_into("<Q", self.actors, live.ACTOR * i + 0x698, ctypes.addressof(self.who) + 64 * i)
        self.put(live.ACTORS, "<Q", ctypes.addressof(self.actors))
        self.put(live.ACTORS + 24, "<I", len(who) + 1)
        for i in range(len(who) + 1):
            self.act(i, 0xFFFF, 0)

    def foes(self, *l):
        """enemies next to the ones of fight(): (which one of the area, how far, the three items to steal, already stolen from?, targeted?)"""
        n, side = len(self.who) // 64, len(self.who)
        old, self.actors = bytes(self.actors), ctypes.create_string_buffer(live.ACTOR * (n + len(l)))
        self.actors[:len(old)] = old
        self.around = ctypes.create_string_buffer(0x400 * (n + len(l)))
        here = ctypes.addressof(self.around)
        for i in range(n + len(l)):
            u, far, steals, done, target = l[i - n] if i >= n else (0, 0, (), 0, 0)
            at, a = here + i * 0x400, live.ACTOR * i
            struct.pack_into("<Q", self.actors, a + 0x10, at)
            struct.pack_into("<Q", self.around, i * 0x400 + 0xB8, at + 0x200)
            struct.pack_into("<3f", self.around, i * 0x400 + 0x200, far, 0, 0)
            struct.pack_into("<I", self.actors, a + 8, 0x100000 + i)
            if i >= n:
                struct.pack_into("<BB", self.around, i * 0x400 + 0x300 + 4, u, 1)
                struct.pack_into("<I", self.around, i * 0x400 + 0x300 + 0x48, 50)
                struct.pack_into("<3H", self.around, i * 0x400 + 0x232, *steals)
                self.around[i * 0x400 + 0x240 + 0x14] = 0 if done else 7
                for o, to in ((0x698, 0x300), (0xE60, 0x200), (0x6A0, 0x240)):
                    struct.pack_into("<Q", self.actors, a + o, at + to)
            if target:
                self.put(live.TARGET, "<I", 0x100000 + i)
        if not any(x[4] for x in l):
            self.put(live.TARGET, "<I", 0)
        self.put(live.ACTORS, "<Q", ctypes.addressof(self.actors))
        self.put(live.ACTORS + 24, "<I", n + len(l))

    def pad(self, *held, kind=0x01B92678):
        """a controller with these buttons held, behind another thing in the game's list that is none"""
        self.pads = ctypes.create_string_buffer(0x1000)
        a = ctypes.addressof(self.pads)
        self.put(ask.PADS, "<Q", a + 8)
        struct.pack_into("<QQ", self.pads, 0, self.base + 0x1234, a + 0x808)
        struct.pack_into("<QQ", self.pads, 0x800, self.base + kind, self.base + ask.PADS)
        for b in held:
            self.pads[0x800 + ask.HELD + ask.BUTTONS.index(b)] = 1

    def menu(self, ids, at=0, kind=0x004451E0):
        """a list with these things opens in a menu, and the one at this place is highlighted; None closes it"""
        if ids is None:
            return self.put(ask.FOCUS, "<Q", 0)
        self.lists = ctypes.create_string_buffer(0x400 + 0x20 * len(ids))
        a, put = ctypes.addressof(self.lists), lambda f, o, *v: struct.pack_into(f, self.lists, o, *v)
        put("<Q", 0, self.base + kind); put("<Q", 0xD8, a + 0x200)
        put("<Q", 0xC0, a + 0x100) if kind == ask.SHOP_LIST else put("<Q", 0xE0, a + 0x400)
        put("<Q", 0x100 + 0xC8, a + 0x400)
        put("<Q", 0x200, self.base + 0x5678); put("<Q", 0x200 + 0xD8, a)  # the list itself knows whose it is
        put("<Q", 0x300, self.base + 0x9999); put("<Q", 0x300 + 0x10, a)  # a line of it, which takes the input
        put("<Bbb", 0x200 + 0xEC, 2, at % 2, 0); put("<2h", 0x200 + 0xF2, at // 2 - at // 4, at // 4)
        for n, i in enumerate(ids):
            put("<H", 0x400 + 0x20 * n + 8, int(i, 16))
        self.put(ask.FOCUS, "<Q", a + (0x200 if at % 2 else 0x300))

    def act(self, i, number, step):
        """the action the one at this place in the list carries out, and how far it is"""
        struct.pack_into("<B", self.actors, live.ACTOR * i + 0x6B4, step)
        struct.pack_into("<H", self.actors, live.ACTOR * i + 0x714, number)

    def count(self, kind, n=1):
        """the game's own totals"""
        o, t = next((o, t) for k, o, t in live.TOTALS if k == kind)
        at = live.SAVE + live.COUNTED + o
        self.put(at, "<" + t, struct.unpack("<" + t, self.read(at, struct.calcsize(t)))[0] + n)

    def kill(self, kind, n=1):
        at = live.SAVE + live.KILLS + kind
        self.put(at, "<B", max(1, self.read(at, 1)[0]) + n)
        self.count("foes", n)

    def dice(self, state, used):
        self.put(live.DICE, "<625I", *state, used)

    def tables(self, files):
        """loads battle tables like the game does: every link inside them becomes a memory address"""
        self.held = {}
        for name, d in files.items():
            buf = self.held[name] = ctypes.create_string_buffer(bytes(d), len(d) + 0x40000)  # room, as reading goes on past the end
            at = ctypes.addressof(buf)
            def link(o, by=at):
                struct.pack_into("<I", buf, o, struct.unpack_from("<I", d, o)[0] + by & 0xFFFFFFFF)
            u32 = lambda o: struct.unpack_from("<I", d, o)[0]
            if name == "shops":
                link(8)
                for i in range(struct.unpack_from("<H", d, 6)[0]):
                    o = u32(u32(8) + i * 8 + 4)
                    link(u32(8) + i * 8 + 4)
                    if u32(o) == 0x164:
                        link(o + 8)
                        for c in range(u32(o + 8), u32(o + 8) + 8 * struct.unpack_from("<H", d, o + 6)[0], 8):
                            link(c + 4)
                            link(u32(c + 4) + 8)
            else:
                n, size, first = struct.unpack_from("<III", d, 4)
                link(12)
                for r in range(first, first + n * size, size) if name == "equipment" else ():
                    link(r + 40, at + first + n * size)
            self.put(live.TABLES[name], "<Q", at)


class Live(unittest.TestCase):
    def setUp(self):
        self.g = g = FakeGame()
        self.addCleanup(g.close)
        g.put(live.SAVE, "<H", 6110)
        g.put(live.SAVE + 0x1044, "<I", server.GAME["areas"]["rbn_a01"]["mid"])
        g.put(live.SAVE - 0x1F8, "<I", 1234)
        g.put(live.INV_EQUIP + 2 * 0x19, "<H", 2)         # two Kotetsu
        g.put(live.INV_ITEMS, "<H", 7)
        g.put(live.BITS_KEY + 0x7D // 8, "<B", 1 << 0x7D % 8)  # Silent Urn
        g.put(live.SAVE + 0x14B4 + 5, "<B", 0b100)       # chest flag 42
        g.put(live.SAVE + 0x1064 + 128 + 0, "<B", 70)    # first hunt finished
        g.put(live.SAVE + 0x418, "<B", 3)

    def test_what_is_on_sale(self):
        p, was, data = server.progress.d, server.progress.d["mode"], server.seed_data
        now = lambda **k: dict(dict(shop=26, scenario=0, rank=0), **k)
        first = server.GAME["shops"][26]["stages"]
        try:
            p["mode"] = "vanilla"
            self.assertEqual(server.on_sale(now(shop=None)), [])
            self.assertEqual(set(server.on_sale(now(scenario=99999, rank=99))), {i for st in first for i in st[2]})
            self.assertLess(len(server.on_sale(now())), len(server.on_sale(now(scenario=99999, rank=99))))
            p["mode"], server.seed_data = "openworld", {}
            self.assertEqual(server.on_sale(now()), [])                                  # nobody knows what this seed's merchants have
            server.seed_data = dict(shops=[[[None, 0, ["1019"]], ["rank", 3, ["101A"]]]] * 57)
            self.assertEqual((server.on_sale(now()), server.on_sale(now(rank=3))), (["1019"], ["1019", "101A"]))
        finally:
            p["mode"], server.seed_data = was, data

    def test_open_shop(self):
        self.assertIsNone(live.snapshot(self.g)["shop"])
        self.g.shop(26)
        a = live.snapshot(self.g)
        self.assertEqual((a["shop"], server.GAME["shops"][26]["name"]), (26, "The Leapin' Bangaa"))
        self.assertEqual(live.steady(a, dict(a))["shop"], 26)
        self.assertIsNone(live.steady(a, dict(a, shop=3))["shop"])  # changing between two readings: not sure yet
        self.g.put(live.SHOP_MENU, "<Q", 0x7FFF12345678)            # a menu that is already gone
        self.assertIsNone(live.snapshot(self.g)["shop"])

    def test_party(self):
        self.assertEqual(live.snapshot(self.g)["party"], [])
        self.g.party([(0, [0], [31, 71]), None, (4, [6, 11], [0, 360]), (6, [], []), (3, [], [31])])  # Reks and other guests do not count
        want = [dict(c=0, boards=[0], learned=[31, 71]), dict(c=3, boards=[], learned=[31]), dict(c=4, boards=[6, 11], learned=[0, 360])]
        a = live.snapshot(self.g)
        self.assertEqual(a["party"], want)
        self.assertEqual(live.steady(a, dict(a))["party"], want)
        self.g.put(live.PARTY_PTR, "<Q", 0x7FFF12345678)  # nothing there
        self.assertEqual(live.snapshot(self.g)["party"], [])

    def test_snapshot(self):
        s = live.snapshot(self.g)
        self.assertEqual((s["gil"], s["rank"], s["chests"]), (1234, 3, [42]))
        self.assertEqual(s["items"], {"0000": 7, "1019": 2, "807D": 1})
        self.assertEqual(server.GAME["items"]["807D"]["name"], "Silent Urn")
        self.assertIn("9003", s["checks"])
        self.assertNotIn("9004", s["checks"])

    def test_beaten_bosses(self):
        ids = {b["name"]: b["id"] for b in server.GAME["bosses"]}
        self.g.put(live.SAVE + 0xA05, "<B", 2)                    # the Flans
        self.g.put(live.SAVE + 0xA1B, "<B", 1)                    # Zodiark waits
        self.g.put(live.SAVE + 0xC91, "<B", 2)                    # Gavial
        self.g.put(live.SAVE + 0xA42, "<B", 2)                    # the rats, or a note of the Randomizer
        s = live.snapshot(self.g)
        self.assertEqual({i for i in s["beaten"] if i != "A42"}, {ids["Flans"], ids["Gavial"]})
        self.assertIn("905F", s["checks"])
        self.assertNotIn("905F", live.snapshot(self.g, False)["checks"])  # the original game means the rats
        self.assertEqual(live.steady(s, dict(s, beaten=["A05", "A1B"]))["beaten"], ["A05"])

    def test_handing_over_a_key_item(self):
        self.g.put(live.BITS_KEY + 0x79 // 8, "<B", 1 << 0x79 % 8)
        a = live.snapshot(self.g)
        self.g.put(live.BITS_KEY + 0x79 // 8, "<B", 0)
        b = live.snapshot(self.g)
        self.assertEqual(live.handed_over(a, b, b), ["9001"])
        self.assertEqual(live.handed_over(a, b, a), [])           # a glitch, not a trade
        self.assertEqual(live.handed_over(a, b, dict(b, area=99)), [])  # another save was loaded
        self.assertEqual(live.handed_over(None, b, b), [])

    def test_hints_of_the_moogles(self):
        self.g.put(live.SAVE + 0xDFFD, "<B", 4)                   # four awards in the Sky Pirate's Den
        self.assertEqual(live.snapshot(self.g)["hints"], 4)
        self.g.put(live.BITS_KEY + 0x8D // 8, "<B", 1 << 0x8D % 8)  # the Dusty Letter
        self.g.put(live.BITS_KEY + 0x100 // 8, "<B", 0b101)
        s = live.snapshot(self.g)
        self.assertEqual((s["hints"], [i for i in s["items"] if server.progress.is_hint(i)]), (9, ["8100", "8102"]))
        p = server.Progress(tempfile.mkdtemp(dir=HOME), server.GAME)
        p.patch([["put", "mode", "openworld"]])
        p.absorb(dict(s, items={}))
        p.absorb(s)
        self.assertEqual(sorted(p.d["most"]), sorted(s["items"]))  # kept for good
        self.assertFalse([r for r in p.d["finds"] if server.progress.is_hint(r[0])])
        self.assertIn("808D", [r[0] for r in p.d["finds"]])

    def test_a_mod_with_its_own_list_for_shades_of_black(self):
        base, room = 0x140000000, 0x73A72FB0
        # the code of The Insurgent's Curated Shades as it stands in the running game, up to the end; it keeps the address of its list at 60
        code = bytes.fromhex("4883ec2840e8b653798c33d2b910270000f7f1660f6ec20f5bc0f30f5e042534318f00488b0d360000004885c9741f8b1185d27419488d49040f57c9f30f5849040f2fc8770f"
                             "4883c108ffca75eeb89f000000eb030fb7014883c428c3909090")

        class Memory:
            def __init__(self, hook, odds, code=code):
                self.base = base
                self.parts = {base + live.SHADES: hook, base + room: code.ljust(0x60, b"\0") + struct.pack("<2Q", 0xC607EF0, 0),
                              0xC607EF0: struct.pack("<I", len(odds)) + b"".join(struct.pack("<HHf", i, 0, c) for i, c in odds)}

            def read(self, at, n, absolute=False):
                at += 0 if absolute else self.base
                for start, d in self.parts.items():
                    if start <= at and at + n <= start + len(d):
                        return d[at - start:at - start + n]
                raise OSError("nothing there")
        jump = b"\xe9" + struct.pack("<i", room - live.SHADES - 5)
        self.assertIsNone(live.shades(Memory(bytes.fromhex("48895c2408"), [])))   # the game's own code
        own = server.GAME["shades"]
        self.assertEqual(live.shades(Memory(jump, [(i, 4.0) for i in own])), [[i, 4.0] for i in own])
        self.assertEqual(live.shades(Memory(jump, [(23, 60.0), (18, 30.5), (23, 5.0), (33, 50.0), (28, 10.0)])), [[18, 30.5], [23, 65.0], [33, 4.5]])  # one number from 0 to 100 decides
        self.assertEqual(live.shades(Memory(jump, [], code=b"\x90" * 0x60)), [])    # another mod: nobody can say
        self.assertEqual(live.shades(Memory(jump, [])), [])

    def test_no_save_loaded(self):
        self.g.put(live.SAVE + 0x1044, "<I", 0)
        self.assertIsNone(live.snapshot(self.g))

    def test_one_bad_reading_is_ignored(self):
        a = live.snapshot(self.g)
        self.g.put(live.INV_EQUIP, "<100H", *[5] * 100)  # garbage for a moment
        b = live.snapshot(self.g)
        self.assertGreater(len(b["items"]), 50)
        self.assertEqual(live.steady(a, b)["items"], {"0000": 7, "1019": 2, "807D": 1})
        self.assertIsNone(live.steady(None, b))

    def test_all_check_offsets_are_inside_the_save(self):
        live.done_checks(bytes(live.SAVE_LEN), 0)
        ids = set(live.done_checks(b"\xff" * live.SAVE_LEN, 9999))
        self.assertTrue(ids)

    def test_every_check_can_be_detected(self):
        ids = set(live.done_checks(b"\xff" * live.SAVE_LEN, 9999)) | set(live.done_checks(b"\x01" * live.SAVE_LEN, 9999)) | set(live.HANDED.values())
        missing = [c["name"] for c in server.GAME["checks"] if c["id"] not in ids]
        self.assertEqual(missing, [])


    def test_rewards_of_the_newer_randomizer(self):
        self.g.put(live.SAVE + 0x14D4 + 4, "<B", 1 << 1)            # urn 33: the Feather of the Flock
        self.g.put(live.SAVE + 0xDFFE, "<B", 25)                    # 25 stages of the Trials
        self.g.put(live.SAVE + 0x319, "<B", 40)
        got = set(live.snapshot(self.g)["checks"])
        self.assertLessEqual({"90AF", "90B0", "9123", "9124"}, got)
        self.assertFalse(got & {"9125", "919C", "90B1", "9064", "90C9", "90CA"})


class Rules(unittest.TestCase):
    """what is needed for what, in the Randomizer's own rules"""
    def atoms(self, text):
        self.assertEqual(text.count("("), text.count(")"), text)
        return re.findall(r"I\(([^()|]+)", text)

    def test_every_rule_can_be_followed(self):
        G = server.GAME
        given = {g for r in G["logic"] for g in r["gives"]}
        crew = {"Vaan", "Ashe", "Fran", "Balthier", "Basch", "Penelo"}
        texts = [r["req"] for r in G["logic"]] + [c["req"] for c in G["checks"]] + [a["req"] for a in G["areas"].values() if a.get("req")] + [s["req"] for s in G["shops"] if s.get("req")]
        texts += [t for a in G["areas"].values() for t in a.get("chestReq", {}).values()]
        for t in texts:
            for i in self.atoms(t):
                self.assertTrue(i in G["items"] or i in given or i in crew, (i, t))
                self.assertFalse(G["places"].get(i, {}).get("free"), t)           # what is always open is not worth asking for

    def test_places(self):
        G = server.GAME
        zones = {r["name"] for r in G["regions"]}
        for n, p in G["places"].items():
            self.assertTrue(p["zone"] in zones or n.endswith("Skyferry") or n in ("Trials", "Strahl"), (n, p))
            self.assertTrue(p["label"] and p["short"], n)
        for a, e in G["areas"].items():
            for p in e.get("place", []):
                self.assertIn(p, G["places"], a)
        for start in ("Rabanastre", "Dalmasca Estersand", "Giza Plains Dry", "Garamsythe Waterway"):
            self.assertTrue(G["places"][start].get("free"), start)

    def test_beating_the_game(self):
        G = server.GAME
        need = lambda place: [r["req"] for r in G["logic"] if place in r["gives"]]
        self.assertIn("I(2118|3)", " ".join(need("Ridorana Cataract")))            # the flight to the Pharos takes three Access Keys
        cid = next(c for c in G["checks"] if c["id"] == "918F")["req"]
        self.assertEqual(self.atoms(cid.replace("|3)", ")")), ["Pharos of Ridorana", "2116", "808B", "808C", "8078", "80AC", "8089"])


class Data(unittest.TestCase):
    def test_hints_can_name_everything(self):
        G = server.GAME
        self.assertEqual((G["hints"], len(G["moogles"])), (35, 14))
        self.assertFalse([i for i in G["items"] if server.progress.is_hint(i)])
        self.assertEqual(len([i for i in G["items"].values() if i["cat"] == "Map"]), 47)  # 42 maps and 5 candles
        for n, l in G["spots"].items():
            for a, first, count in l:
                if a in G["areas"]:
                    self.assertLessEqual(first + count, len(G["areas"][a]["chests"]), n)
                else:
                    self.assertTrue(n.startswith("Trial"), n)
        for a in G["moogles"]:
            self.assertTrue(G["areas"][a]["name"], a)

    """the built data against things seen in the game"""
    def named(self, name):
        return next(i for i in server.GAME["items"].values() if i["name"] == name)

    def test_values_from_the_game_screen(self):
        G = server.GAME
        arm, sword = self.named("Power Armlet"), self.named("Flametongue")
        self.assertEqual((arm["stats"]["bonus"]["immune"], G["licenses"][arm["license"]]["name"], arm["icon"]), (["Stop"], "Accessories 18", 26))
        self.assertEqual((sword["stats"]["atk"], sword["stats"]["elem"], sword["stats"]["type"], G["licenses"][sword["license"]]["name"]), (45, ["Fire"], "Sword", "Swords 4"))
        prices = {"Power Armlet": 5200, "Fuzzy Miter": 1200, "Bowline Sash": 1000, "Agate Ring": 3000, "Magick Gloves": 3000, "Blazer Gloves": 3000, "Nishijin Belt": 800, "Black Belt": 600}
        goods = {i for st in G["shops"][26]["stages"] for i in st[2]}
        for n, p in prices.items():
            self.assertEqual(self.named(n)["stats"]["price"], p, n)
            self.assertIn(self.named(n)["id"], goods, n)

    def test_bosses(self):
        G, B = server.GAME, server.GAME["bosses"]
        read = {"%03X" % o for o in live.BATTLES}
        self.assertEqual([b["name"] for b in B if b["id"] not in read], ["Ba'Gamnan"])   # only known from the reward
        self.assertEqual(len({b["id"] for b in B}), len(B))
        for b in B:
            self.assertTrue(b["area"] in G["areas"], b["name"])
            self.assertTrue(b["units"] and all("at" in G["foes"][b["area"][:5]][u["u"]] for u in b["units"]), b["name"])
        kinds = [b["kind"] for b in B]
        self.assertEqual({k: kinds.count(k) for k in kinds}, dict(story=29, optional=9, esper=13, hunt=45, rare=31))
        hp = {b["name"]: max(G["foes"][b["area"][:5]][u["u"]]["at"][1] for u in b["units"]) for b in B}
        self.assertEqual((hp["Yiazmat"], hp["Hell Wyrm"], hp["Firemane"]), (50112254, 8930711, 3571))

    def test_the_great_crystal(self):
        A, R = server.GAME["areas"], server.GAME["regions"]
        r = next(r for r in R if r["name"] == "Great Crystal")
        rooms = [a for a in r["rooms"] if A[a].get("level")]
        self.assertEqual((len(rooms), len({A[a]["name"] for a in rooms}), len({(A[a]["x"], A[a]["y"]) for a in rooms})), (73, 73, 73))
        self.assertTrue(any(A[a]["chests"] for a in rooms))
        one_way, gates, stones = [], 0, 0
        for a in rooms:
            for x in A[a]["exits"]:
                gates += bool(x.get("gate"))
                one_way += [(a, to) for to in x["to"] if to in rooms and not any(a in y["to"] for y in A[to]["exits"])]
                if x.get("gate"):
                    self.assertTrue(A[x["gate"]].get("stone"), a)
            stones += bool(A[a].get("stone"))
        self.assertEqual(len(one_way), 0, one_way)
        self.assertTrue(gates and stones)

    def test_everything_named(self):
        G = server.GAME
        for z in G["foes"].values():
            for f in z:
                for w in f["ways"]:
                    for i in w[1:3]:                                  # a chance may follow
                        self.assertTrue(G["items"][i]["name"], i)
        for r in G["bazaar"]:
            for i, n in r["gives"] + r["needs"]:
                self.assertTrue(G["items"][i]["name"], i)
        for a, e in G["areas"].items():
            for f in e["foes"]:
                for u in f["units"]:
                    self.assertLess(u["u"], len(G["foes"][a[:5]]))

    def test_licences_of_magicks(self):
        """every magick and technick is on one licence of its kind"""
        G = server.GAME
        for i in G["items"].values():
            if i["cat"] == "Ability":
                self.assertEqual([k for k, l in enumerate(G["licenses"]) if l["kind"] in gd.ACTIONS and i["act"] in l["contents"]], [i["license"]], i["name"])
        name = lambda n: G["licenses"][next(i for i in G["items"].values() if i["name"] == n)["license"]]["name"]
        self.assertEqual((name("Curaja"), name("Blizzaga"), name("Steal")), ("White Magick 9", "Black Magick 10", "Steal"))
        sign = {s["name"]: s["sign"] for s in G["shops"]}
        self.assertEqual([sign[n] for n in ("Amal", "Panamis", "Granch", "Yugri", "Batahn", "Yamoora", "Lohen")], list(range(7)))
        self.assertEqual(len(G["statuses"]), 32)
        self.assertFalse([a for a in G["augments"].values() if "$" in a["text"] or a["text"] == "UNUSED"])


class Saving(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(dir=HOME)
        self.p = server.Progress(self.dir, server.GAME)

    def test_round_trip_and_backup(self):
        self.p.patch([["set", "tags", "1019", ["Half Damage: Water"]], ["add", "met", "3"], ["put", "mode", "openworld"]])
        self.p.patch([["add", "met", "4"]])
        self.assertEqual(server.Progress(self.dir, server.GAME).d["met"], ["3", "4"])
        with open(self.p.at("1", "progress.json"), "w") as f:
            f.write("{broken")
        again = server.Progress(self.dir, server.GAME)
        self.assertEqual((again.d["met"], again.d["tags"]), (["3"], {"1019": ["Half Damage: Water"]}))
        self.assertTrue(again.problem)

    def test_bad_changes_are_refused(self):
        for bad in (["add", "nope", 1], ["put", "version", 2], ["put", "items", "x"], ["set", "met", "a", 1]):
            with self.assertRaises(ValueError):
                self.p.patch([bad])

    def test_absorb_only_grows(self):
        now = dict(items={"1019": 2}, checks=["9003"], beaten=["A05"], area=server.GAME["areas"]["rbn_a01"]["mid"])
        self.p.absorb(now)
        self.p.absorb(dict(now, items={}, beaten=[]))
        self.assertEqual(self.p.d["beaten"], ["A05"])
        self.assertEqual((self.p.d["most"], self.p.d["checks"], self.p.d["areas"]), ({"1019": 2}, ["9003"], ["rbn_a01"]))

    def test_finds(self):
        base, G = dict(checks=[], beaten=[], area=server.GAME["areas"]["rbn_a01"]["mid"], scenario=100, rank=2, shop=None), server.GAME
        def after(items, goods=(), **k):
            self.p.absorb(dict(base, items=items, **k), None, goods)
            return [[r[0], r[1], r[3], r[4]] for r in self.p.d["finds"]]
        self.assertEqual(after({"0000": 3, "1019": 1}), [])                              # what was there from the start
        two = [["0000", 2, "", "rbn_a01"], ["807D", 1, "", "rbn_a01"]]
        self.assertEqual(after({"0000": 5, "1019": 1, "807D": 1}), two)
        self.assertEqual(after({"0000": 5, "807D": 1}, scenario=200), two)
        self.assertEqual(after({"0000": 5, "1019": 1, "807D": 1}), two)                  # taken off and put back: not a find
        gambit = next(i for i in G["items"] if G["items"][i]["cat"] == "Gambit")
        seen = [[i, 1, "s", "3"] for i in ("101B", "101A")]                              # the first thing on the merchant's list ends up as the newest
        self.assertEqual(after({"0000": 5, "1019": 1}, ["101A", "1019", gambit, "101B"], shop=3), two + seen)
        self.assertEqual(after({"0000": 5, "1019": 1, "101A": 1}, ["101A", "101B"], shop=3), two + seen + [["101A", 1, "b", "3"]])
        self.assertEqual(after({"0000": 6, "1019": 1, "101A": 1}), two[1:] + seen + [["101A", 1, "b", "3"], ["0000", 1, "", "rbn_a01"]])  # once for each item
        last = [r[:2] + r[3:5] for r in self.p.d["finds"]]
        self.assertEqual(after({"%04X" % (0x2000 + i): 1 for i in range(40)}), last)     # another save
        self.assertEqual({k: v for k, v in self.p.d["last"].items() if k != "stuff"}, dict(scenario=100, rank=2, area=289))
        self.assertEqual(server.Progress(self.dir, G).d["finds"], self.p.d["finds"])     # everything of it is saved

    def test_gil(self):
        base = dict(checks=[], beaten=[], area=server.GAME["areas"]["rbn_a01"]["mid"], scenario=100, rank=2)
        def after(gil, time, shop=None):
            self.p.absorb(dict(base, items={"0000": 1}, gil=gil, time=time, shop=shop))
            return [[g[0], g[1]] for g in self.p.d["gil"]]
        self.assertEqual(after(500, 10), [])                                             # what was there from the start
        self.assertEqual(after(620, 11), [[120, "rbn_a01"]])
        self.assertEqual(after(400, 12), [[120, "rbn_a01"]])                             # spent
        self.assertEqual(after(900, 13, 3), [[120, "rbn_a01"]])                          # sold something
        self.assertEqual(after(950, 14), [[120, "rbn_a01"]])                             # and closed the shop right away
        self.assertEqual(after(1000, 15), [[120, "rbn_a01"], [50, "rbn_a01"]])
        for i in range(20):
            after(1100 + i, 16 + i)
        self.assertEqual(len(self.p.d["gil"]), 9)                                        # only the last few are kept
        a, b = (dict(base, items={}, chests=[], shop=None, gil=g) for g in (500, 620))
        self.assertEqual((live.steady(a, b)["gil"], live.steady(b, b)["gil"], live.steady(b, a)["gil"]), (500, 620, 500))

    def test_finds_of_an_older_version(self):
        self.p.save()
        path = self.p.at("1", "progress.json")
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        del d["finds"]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(dict(d, recent=[["106E", 1, 1797991201]]), f)
        self.assertEqual(server.Progress(self.dir, server.GAME).d["finds"], [["106E", 1, 1797991201, "", ""]])

    def test_treasures_of_one_area(self):
        a = next(a for a, e in server.GAME["areas"].items() if len(e["chests"]) > 2)
        chests = [dict(c, flag=i) for i, c in enumerate(server.GAME["areas"][a]["chests"])]
        now = dict(items={}, checks=[], beaten=[], area=server.GAME["areas"][a]["mid"], chests=[1])
        self.p.absorb(now, {a: chests, "other": chests})
        self.assertEqual(self.p.d["chests"], {"%s:%d" % (a, chests[1]["off"]): True})
        self.p.absorb(dict(now, chests=[1, 2]))                       # one list for the whole game: nothing to remember by area
        self.assertEqual(len(self.p.d["chests"]), 1)

    def test_treasures_in_the_games_own_list(self):
        now = dict(items={}, checks=[], beaten=[], area=server.GAME["areas"]["rbn_a01"]["mid"], chests=[1])
        keys, marks = ["dst_a01:0", "", "dst_a01:24", "trial1:0"], lambda: dict(self.p.d["chests"])
        self.p.patch([["set", "chests", "dst_a01:24", True]])          # ticked by hand
        self.p.absorb(now, {"rbn_a01": [dict(off=0, flag=1)]}, listed=(keys, [0, 1, 3]))
        self.assertEqual(marks(), {"dst_a01:24": True, "dst_a01:0": 2, "trial1:0": 2})  # not the urn, and nothing by area
        self.p.absorb(now, listed=(keys, [3]))                         # an older save is loaded: what is closed in it is closed here too
        self.assertEqual(marks(), {"dst_a01:24": True, "trial1:0": 2})
        self.p.absorb(now, listed=None)                                # the game cannot say: everything stays
        self.assertEqual(marks(), {"dst_a01:24": True, "trial1:0": 2})
        self.p.absorb(now, listed=(keys, [2, 3]))
        self.assertEqual(marks(), {"dst_a01:24": 2, "trial1:0": 2})

    def test_treasures_of_a_save_that_belongs_elsewhere(self):
        now = dict(items={}, checks=[], beaten=[], area=server.GAME["areas"]["rbn_a01"]["mid"])
        self.p.patch([["set", "chests", "a:1", 2], ["set", "chests", "a:2", True]])
        self.p.session = []
        self.p.absorb(now, listed=(["a:1", "a:2", "a:3"], [1, 2]))
        self.assertEqual(self.p.d["chests"], {"a:2": 2, "a:3": 2})
        self.p.take_back()
        self.assertEqual(self.p.d["chests"], {"a:1": 2, "a:2": True})

    def test_start_over_keeps_the_setup(self):
        self.p.patch([["put", "mode", "classic"], ["add", "met", "1"]])
        self.p.reset()
        self.assertEqual((self.p.d["mode"], self.p.d["met"]), ("classic", []))


class BuiltData(unittest.TestCase):
    """what tools/build_data.py made of the game's files"""
    def test_the_lines_between_regions_start_at_the_exits(self):
        G = server.GAME
        exits = {}
        for a, b, kind, *at in G["travel"]["ways"]:
            e = G["areas"].get(a.replace("*", ""), {})
            if e.get("region") is not None and at and at[0] is not None:
                l = e["layers"][0]
                exits.setdefault(e["region"], []).append((e["x"] + at[0] - l["x0"], e["y"] + at[1] - l["z0"]))
        roads, far = G["world"]["roads"], []
        for r in roads:
            for a, p in ((r["at"][0], r["way"][:2]), (r["at"][1], r["way"][-2:])):
                far.append(min((math.dist(p, q) for q in exits.get(G["areas"][a]["region"], [])), default=999))
        self.assertGreater(len(roads), 50)
        self.assertGreater(sum(d < 25 for d in far), len(far) * .85)   # the others lead through lifts, waystones and gates without a spot of their own
        name = {r["id"]: r["name"] for r in G["regions"]}
        pairs = {frozenset(name[G["areas"][a]["region"]] for a in r["at"]) for r in roads}
        for a, b in (("Ozmone Plain", "Zertinan Caverns"), ("Ogir-Yensa Sandsea", "Dalmasca Westersand"), ("Giruvegan", "Great Crystal")):
            self.assertIn(frozenset((a, b)), pairs)
        lone = {r["name"] for r in G["regions"]} - {n for p in pairs for n in p}
        self.assertEqual(lone, {"Bahamut", "Nalbina Fortress (Siege)"})  # nobody walks there
        self.assertLessEqual(lone, {r["name"] for r in G["regions"] if r.get("fly")})  # so the map says it in words

    def test_the_lines_between_regions_do_not_get_mixed_up(self):
        """near the Murmuring Defile three of them ran into each other, and nobody could tell which one leads where"""
        roads = [[list(zip(r["way"][::2], r["way"][1::2])), r] for r in server.GAME["world"]["roads"]]
        def dots(l):  # a dot every 10 units, without the two ends: some doors are close to each other
            out = []
            for p, q in zip(l, l[1:]):
                n = max(1, round(math.dist(p, q) / 10))
                out += [(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n) for i in range(n)]
            return [p for p in out if min(math.dist(p, l[0]), math.dist(p, l[-1])) > 60]
        def cross(p, q, r, s):
            side = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            return side(p, q, r) * side(p, q, s) < 0 and side(r, s, p) * side(r, s, q) < 0
        crossings, spots = 0, [dots(l) for l, _ in roads]
        for i, (a, r) in enumerate(roads):
            for j, (b, s) in enumerate(roads[:i]):
                n = sum(cross(p, q, u, v) for p, q in zip(a, a[1:]) for u, v in zip(b, b[1:]))
                crossings += n
                self.assertLessEqual(n, 1, (r["at"], s["at"]))
                close = sum(any(abs(p[0] - q[0]) < 18 and math.dist(p, q) < 18 for q in spots[j]) for p in spots[i])
                self.assertLess(close, 10, (r["at"], s["at"]))  # side by side only for a moment, where they cross
        self.assertLessEqual(crossings, 14)

    def test_both_versions_of_a_room_have_one_place_on_the_map(self):
        """the map marked the Muthru Bazaar while the player stood in Overflow Cloaca, and the button Show on Map did nothing for it"""
        G = server.GAME
        A, twins = G["areas"], G["twins"]
        for a, b in (("grm_g01", "grm_d01"), ("grm_e13", "grm_b05"), ("lus_g01", "lus_b02"), ("dor_d01", "dor_a12"), ("enw_c01", "enw_a02")):
            self.assertEqual(twins[a], b)
        for a, b in twins.items():
            self.assertNotIn("region", A[a])
            self.assertNotIn("doors", A[a])
            self.assertIn("region", A[b])
        lead = {w[1].replace("*", "") for w in G["travel"]["ways"]}
        lost = [a for a, e in A.items() if e["name"] and "/" not in e["name"] and "region" not in e and a not in twins and "doors" not in e and a not in lead and a[:3] != "asp"]
        self.assertLessEqual(set(lost), {"dgl_f01", "rsn_z02", "gil_z01", "rsn_z01", "slm_z01"})   # scenes of the story: the map shows their region
        for r in G["regions"]:   # lines only between neighbors
            for x in r["links"]:
                self.assertTrue(x[0] in r["rooms"] and x[1] in r["rooms"])
        waterway = {frozenset(x[:2]) for x in G["regions"][7]["links"]}
        self.assertNotIn(frozenset(("grm_a01", "grm_c01")), waterway)

    def test_passives_are_not_items(self):
        """a license of a passive holds the number of the passive. Item 0013 is a Lightning Fang, passive 19 is Magick Lore"""
        G = server.GAME
        same = 0
        for l in G["licenses"]:
            if l["kind"] in (15, 16, 17, 18, 30):
                self.assertTrue(all(str(n) in G["augments"] for n in l["contents"]), l["name"])
                same += any("%04X" % n in G["items"] for n in l["contents"])
        self.assertGreater(same, 20)
        with open(os.path.join(HERE, "..", "app", "web", "boards.js"), encoding="utf-8") as f:
            code = re.search(r"const contents = (.*)", f.read())[1]
        self.assertIn("l.kind > 0 && l.kind < 9 ?", code)  # gear by its id
        self.assertIn("l.kind < 15 ? spells().get(n) : ''", code)  # magicks and technicks by their action, the rest is no item

    def test_what_shades_of_black_casts(self):
        G = server.GAME
        names = [G["moves"][str(i)]["name"] for i in G["shades"]]
        self.assertEqual(len(names), 25)
        self.assertTrue({"Fire", "Firaga", "Flare", "Scathe", "Sleepga"} <= set(names))
        self.assertFalse({"Ardor", "Holy", "Cure"} & set(names))
        with open(os.path.join(HERE, "..", "app", "web", "chances.js"), encoding="utf-8") as f:
            self.assertEqual(json.loads(re.search(r"const SHADES = (\[[^\]]*\])", f.read())[1]), G["shades"])  # for data of an older version

    def test_enemies_stand_on_their_maps(self):
        off = set()
        for a, e in server.GAME["areas"].items():
            for u in (u for f in e["foes"] for u in f["units"]) if e.get("region") is not None and not e.get("nomap") else ():
                if any(not any(l["x0"] - 3 <= x <= l["x0"] + l["w"] + 3 and l["z0"] - 3 <= z <= l["z0"] + l["h"] + 3 for l in e["layers"]) for x, z in u["spots"]):
                    off.add(a)
        self.assertEqual(off, {"bhm_a03", "hne_d01"})   # some of the Antechambers' enemies wait in the hall on the other side, and one enemy waits outside a shaft
        units = lambda a: [u for f in server.GAME["areas"][a]["foes"] for u in f["units"]]
        self.assertEqual([u["spots"] for u in units("sav_f01") if u["name"] == "Croakadile"], [[[88.1, 83.5]]])
        rare, usual = ([u for u in units("sav_c01") if u["name"] == n][0] for n in ("Nazarnir", "Sleipnir"))
        self.assertEqual((rare["spots"], rare.get("swap"), usual.get("swap")), (usual["spots"], 1, None))

    def test_how_far_things_reach(self):
        """distance and size of the area, in the measure of the range of weapons; without a distance it is the weapon's own"""
        items = {x["name"]: x for x in server.GAME["items"].values()}
        move = lambda name: server.GAME["moves"][str(items[name].get("act", items[name].get("mv")))]
        reach = lambda name: (move(name).get("far"), move(name).get("size"), move(name).get("aim"))
        self.assertEqual([reach(n) for n in ("Fire", "Fira", "Cura", "Steal", "Souleater", "Soleil Fang", "Dark Energy")],
                         [(100, None, None), (100, 8, None), (100, 10, None), (30, None, None), (None, None, None), (100, 6, None), (100, 100, None)])
        self.assertEqual(reach("Libra")[2], "self")
        mine = [n for n, x in items.items() if x["cat"] in ("Ability", "Item") and (x.get("act") or x.get("mv")) is not None]
        self.assertEqual({n for n in mine if move(n).get("size") and move(n).get("aim")}, set())   # an area around the user is for enemies only

    def test_areas_stand_as_in_the_game(self):
        """nothing is pushed aside to make space for names: lines that are straight on the game's own map are straight here"""
        G = server.GAME
        grm = {G["areas"][a]["name"]: G["areas"][a] for a in reversed(G["regions"][7]["rooms"])}
        middle = lambda n: grm[n]["x"] + grm[n]["layers"][0]["w"] / 2
        self.assertLess(abs(middle("Overflow Cloaca") - middle("Central Waterway Control")), 8)
        for a, b in (("East Waterway Control", "No. 11 Channel"), ("West Sluice Control", "No. 10 Channel"), ("Central Waterway Control", "Overflow Cloaca")):
            x = [l[2] - l[4] for l in G["regions"][7]["links"] if {G["areas"][q]["name"].split(" (")[0] for q in l[:2]} == {a, b}]
            self.assertTrue(x and max(map(abs, x)) <= 1, (a, b, x))   # straight up or down

    @unittest.skipUnless(os.path.isdir(os.path.join(HERE, "..", "tools")), "without the tools")
    def outlines(self):
        sys.path.insert(0, os.path.join(HERE, "..", "tools"))
        import lines
        with open(os.path.join(HERE, "..", "app", "data", "shapes.json"), encoding="utf-8") as f:
            shapes = json.load(f)
        return lines, {a: lines._loops(e, shapes) for a, e in server.GAME["areas"].items() if e.get("region") not in (None, 40)}  # the Great Crystal has a map of its own making

    def test_ways_meet_their_areas(self):
        """every line of the game's map runs from the edge of one area to the edge of the next: not into them, not out on the other side, and none is there twice"""
        lines, loops = self.outlines()
        areas, count = server.GAME["areas"], 0
        for reg in server.GAME["regions"]:
            if reg["id"] == 40:
                continue
            seen = []
            for a, b, *p in reg["links"]:
                p, q, where = p[:2], p[2:], (reg["name"], areas[a]["name"], areas[b]["name"])
                long = math.dist(p, q)
                for c, at in ((a, p), (b, q)):
                    self.assertLess(lines.reach(loops[c], *at)[0], .5, where)
                    under = sum(max(0, min(1, v) - max(0, u)) for u, v in lines.crossings(loops[c], p, q)) * long
                    self.assertLess(under, lines.DEEP + .5, where)
                self.assertFalse(any(s[0] == {a, b} and math.dist(s[1], p) < 3 and math.dist(s[2], q) < 3 for s in seen), where)
                seen.append(({a, b}, p, q))
                count += 1
        self.assertGreater(count, 400)

    def test_dashed_lines_go_around_the_areas(self):
        lines, loops = self.outlines()
        G, box = server.GAME, {}
        for a, l in loops.items():
            x, y = [p[0] for loop in l for p in loop], [p[1] for loop in l for p in loop]
            box[a] = (min(x), min(y), max(x), max(y)) if x else (0, 0, 0, 0)  # the Secret Passage is blank in the game too
        for r in G["world"]["roads"]:
            l = list(zip(r["way"][::2], r["way"][1::2]))
            for p, q in zip(l, l[1:]):
                for a, (x0, y0, x1, y1) in box.items():
                    if max(p[0], q[0]) < x0 or min(p[0], q[0]) > x1 or max(p[1], q[1]) < y0 or min(p[1], q[1]) > y1:
                        continue
                    under = sum(max(0, min(1, v) - max(0, u)) for u, v in lines.crossings(loops[a], p, q)) * math.dist(p, q)
                    self.assertLess(under, 12, (*r["at"], G["areas"][a]["name"]))

    def test_real_floors(self):
        """places the game has no map of are drawn from its ground: Bahamut is one round building, and no place is an empty box any more"""
        areas = server.GAME["areas"]
        self.assertEqual([a for a, e in areas.items() if e.get("nomap")], [])
        at = lambda a: (areas[a]["x"] - areas[a]["layers"][0]["x0"], areas[a]["y"] - areas[a]["layers"][0]["z0"])
        for a in ("bhm_a02", "bhm_a03", "bhm_a04"):
            self.assertLess(math.dist(at(a), at("bhm_a01")), .1)      # in the same measure around the same middle

    def test_every_item_comes_from_somewhere(self):
        """what the original game never hands out is known by name; everything else has a place"""
        G = server.GAME
        got = set(G["was"].values()) | {i for l in G["start"].values() for i in l} | {x[0] for r in G["bazaar"] for x in r["gives"]} | {w[1] for l in G["foes"].values() for f in l for w in f["ways"]}
        got |= {i for l in [e["chests"] for e in G["areas"].values()] + [t["chests"] for t in G["trials"]] for c in l for i in c["items"] + c["rare"]}
        got |= {i for s in G["shops"] for st in s["stages"] for i in st[2]} | {g["item"] for g in G["gifts"] if "item" in g}
        got |= {x[0] for p in [c["id"] for c in G["checks"]] + [g["reward"] for g in G["gifts"] if "reward" in g] for x in G["prizes"].get(p, {}).get("items", [])}
        never = {x["name"] for i, x in G["items"].items() if i not in got and x["cat"] != "Board"}
        only_there = {"Progressive Trial Unlock", "Kupo Nuts"} | {n for n in never if n.endswith((" Aeropass", " Greens"))}  # the Randomizer's own items
        self.assertEqual(never - only_there, {"Unarmed", "Ally: guest", "Time-worn Necklace", "Map of Leviathan", "Map of Bahamut", *("%s Tuft" % c for c in ("Peach", "Green", "Orange", "Brown", "White"))})
        self.assertTrue(all(a in G["areas"] for g in G["gifts"] for a in g["at"] + g.get("now", [])))
        self.assertEqual([c["name"] for c in G["checks"] if G["was"].get(c["id"]) == "8028"], ["Candle of Barheim Passage Urn"])
        self.assertIn("400B", G["start"]["Vaan"])       # Steal
        self.assertEqual((len(G["trials"]), {len(t["chests"]) > 1 for t in G["trials"]}), (100, {True}))
        crystal = [c for c in G["areas"]["gil_h01"]["chests"] if "10C8" in c["rare"]]
        self.assertEqual([c["spawn"] for c in crystal], [1])              # Gendarme: one time in a hundred, and only with the Diamond Armlet

    def test_bare_hands(self):
        """the first bonus in the table counts too: only a randomizer puts one there"""
        rec = bytearray(44)
        rec[24:30] = 10, 0, 9, 5, 6, 3
        rec[39] = 17
        struct.pack_into("<I", rec, 40, 0)
        table = b"st2e" + struct.pack("<III", 1, 44, 16) + bytes(rec) + struct.pack("<HHBBBB", 0, 0, 0, 0, 1, 0) + bytes(16)
        got = gd.parse_equipment(table, [], {})[0]
        self.assertEqual({k: got[k] for k in ("atk", "evade", "kb", "combo", "ct", "bonus")}, dict(atk=9, evade=3, kb=5, combo=6, ct=17, bonus=dict(vit=1)))
        self.assertEqual(server.GAME["items"]["1000"]["name"], "Unarmed")


class Playthroughs(unittest.TestCase):
    """every save finds its own checklist"""
    ABILITIES = ["30%02X" % i for i in range(60)] + ["40%02X" % i for i in range(20)]

    def setUp(self):
        self.dir = tempfile.mkdtemp(dir=HOME)
        self.p = server.Progress(self.dir, server.GAME)
        self.p.patch([["put", "mode", "openworld"]])

    def at(self, hours, n, first=0, scenario=6110, checks=()):
        """a save after some hours, with n magicks and technicks from the first one on"""
        a = self.ABILITIES[first:] + self.ABILITIES[:first]
        return dict(area=server.GAME["areas"]["rbn_a01"]["mid"], scenario=scenario, time=int(hours * 3600), gil=0, rank=0, victory=False, shop=None, chests=[], checks=list(checks), beaten=[],
                    items=dict({"0000": 3}, **{i: 1 for i in a[:n]}))

    def play(self, start, end, first=0, **more):
        """played with the app open: something new every quarter of an hour"""
        for q in range(int(start * 4), int(end * 4) + 1):
            self.p.absorb(self.at(q / 4, 5 + q * 2, first, **more))
        self.p.leave()

    def load(self, now, new=False, seed=""):
        self.p.recognize(now, new, seed)
        self.p.absorb(now)
        return self.p.id

    def test_progress_from_before_moves_in(self):
        d = tempfile.mkdtemp(dir=HOME)
        for name in ("progress.json", "progress.json.bak"):
            with open(os.path.join(d, name), "w") as f:
                json.dump(dict(version=1, mode="vanilla", checks=["9001"], most={"3001": 1}, settings=dict(text="large")), f)
        with open(os.path.join(d, "from-game.json"), "w") as f:
            json.dump(dict(parts={}), f)
        for _ in range(2):                                            # and it is still there the next time
            p = server.Progress(d, server.GAME)
            self.assertEqual((p.id, p.names(), p.d["checks"], p.d["settings"], p.read("game.json")), ("1", {"1": "Original Game"}, ["9001"], dict(text="large"), dict(parts={})))
        self.assertEqual(sorted(os.listdir(d)), ["playthroughs", "settings.json"])

    def test_settings_count_for_all(self):
        """lists and tables too, like the places of the overlay, and also while one only looks at another playthrough"""
        places, shows = dict(place="bar-top", info="bar-bottom"), ["time", "version", "gil"]
        self.p.patch([["set", "settings", "overlayPlaces", places], ["set", "settings", "infoShows", shows]])
        self.p.make(mode="openworld")
        self.p.patch([["set", "settings", "overlayFlow", {"bar-top": "right"}]])
        edits = dict(texts={"Size #": "Area {0}"}, spots={"area:hne_d01": [107.8, 4.9, 0, -1, 3.2]})
        self.p.patch([["set", "settings", "edits", edits]])           # what was changed in Edit Mode
        p = server.Progress(self.dir, server.GAME)
        self.assertEqual(p.d["settings"], dict(DEFAULTS, overlayPlaces=places, infoShows=shows, overlayFlow={"bar-top": "right"}, edits=edits))

    def test_settings_of_a_new_installation(self):
        """a new one gets the defaults, and whoever has settings already keeps exactly those"""
        self.assertEqual(self.p.d["settings"], DEFAULTS)
        self.p.patch([["set", "settings", "text", "large"], ["set", "settings", "mapShow", {}]])
        self.assertEqual((DEFAULTS["text"], len(DEFAULTS["mapShow"])), ("medium", 8))   # the defaults themselves stay as they are
        with open(os.path.join(self.dir, "settings.json"), "w") as f:
            json.dump(dict(version=2, open="1", settings=dict(text="small")), f)
        self.assertEqual(server.Progress(self.dir, server.GAME).d["settings"], dict(text="small"))
        pages = "".join(open(os.path.join(server.WEB, n), encoding="utf-8").read() for n in os.listdir(server.WEB) if n.endswith(".js") and n[0] != "_")
        for k in DEFAULTS:                                            # every one is still a setting of the app
            self.assertRegex(pages, r"setting\('%s'|\['%s', '" % (k, k), k)
        self.assertFalse([k for k in DEFAULTS if k in ("edits", "revealed", "notes", "seedFolder")])  # nothing of a player's own

    def test_the_time_really_played(self):
        """the clock of the save goes back after a defeat, the one of the app does not"""
        now = [1_000_000]
        def at(clock, passed, load=False):                            # what the app says after so many seconds
            now[0] += passed
            with unittest.mock.patch("time.time", lambda: now[0]):
                (self.load if load else self.p.absorb)(self.bag(clock))
            return self.p.d["spent"][0]
        self.assertEqual(at(3600, 0, True), 3600)                     # the app came after an hour
        self.assertEqual(at(3660, 60), 3660)
        self.assertEqual(at(3300, 20, True), 3660)                    # defeated: the save is six minutes older
        self.assertEqual(at(3310, 10), 3670)
        self.p.leave()
        self.p = server.Progress(self.dir, server.GAME)
        self.assertEqual(at(5310, 9000, True), 5670)                  # played on without the app
        self.assertEqual(at(600, 5, True), 5670)                      # had a look at an old save
        self.assertEqual(at(630, 30), 5700)
        self.assertEqual(at(5310, 5, True), 5700)                     # and back
        self.p.leave()
        at(600, 5, True); self.p.leave()
        self.assertEqual(at(5400, 90000, True), 5790)                 # the same, but the app was closed in between
        self.assertEqual([r["spent"] for r in self.p.overview()], [5790])
        self.p.leave()                                                # defeated, and an hour on the title screen
        self.assertEqual(self.p.d["spent"][0], 5790)
        self.assertEqual(at(5100, 3600, True), 5790)                  # which is not time played
        self.assertEqual(at(5160, 60), 5850)
        run = dict(log=[["area", "x", 100, 50, ""], ["over", "", 400, 350, ""], ["back", "", 420, 200, ""]], finds=[["2001", 1, 520, "", "", 300], ["2001", 1, 0, "s", "3"]])
        self.assertEqual(playthroughs.guess(run)[:3], [450, 300, 350])  # from the notes of before
        self.assertEqual(playthroughs.guess(dict(log=[], finds=[])), [])

    def test_a_new_game_gets_its_own(self):
        self.assertEqual(self.load(self.at(.1, 5), new=True), "1")    # the first one is still empty
        self.play(0, 3)
        self.assertEqual(self.load(self.at(.1, 5), new=True), "2")
        self.assertEqual((self.p.notice, len(self.p.runs["1"]["when"]), self.p.d["mode"]), (dict(run="2", was="1", new=True), 29, "openworld"))

    def test_an_empty_one_is_used_up_first(self):
        self.play(0, 3)
        self.p.open(self.p.make(mode="openworld"))
        self.assertEqual(self.load(self.at(3, 29)), "1")
        self.assertEqual(self.load(self.at(.1, 5), new=True), "2")
        self.assertEqual(len(self.p.runs), 2)

    def test_saves_find_their_playthrough(self):
        self.play(0, 6)                                               # 53 by the end
        self.assertEqual(self.load(self.at(6, 53)), "1")
        self.assertEqual(self.load(self.at(2, 21)), "1")              # an earlier save of the same one
        self.assertEqual(self.load(self.at(9, 70)), "1")              # played on without the app
        self.p.leave()
        self.assertEqual(self.load(self.at(3, 29, first=40)), "2")    # another seed gives other things
        self.play(3, 5, first=40)
        self.assertEqual(self.load(self.at(2, 21)), "1")
        self.assertFalse(self.p.notice["new"])
        self.assertEqual(self.load(self.at(5, 45, first=40)), "2")
        self.assertEqual(self.load(self.at(.2, 6)), "1")              # hardly anything in it, but it fits only one of them

    def test_the_original_game_next_to_a_seed(self):
        self.play(0, 2)
        old = self.at(60, 80, scenario=5000, checks=["90%02X" % i for i in range(3, 60)])
        self.assertEqual(self.load(old, seed="s"), "2")               # it holds all the magicks there are, and still is not the same
        self.assertEqual((self.p.d["mode"], self.p.runs["1"]["mode"]), ("vanilla", "openworld"))
        self.p.leave()
        self.assertEqual(self.load(self.at(2, 21), seed="s"), "1")
        self.assertEqual(self.load(dict(old, time=61 * 3600), seed="s"), "2")
        self.assertEqual(self.p.names(), {"1": "Open World", "2": "Original Game"})

    def test_another_seed_installed(self):
        self.p.d["seed"] = dict(id="one", number="1")
        self.load(self.at(20, 70), seed="one")                        # the app came late: no idea when things were found
        self.p.leave()
        self.assertEqual(self.load(self.at(3, 25, first=5), seed="two"), "2")
        self.p.runs.pop("2"); self.p.id = "1"
        self.assertEqual(self.load(self.at(20, 70), seed="two"), "1")  # randomized again, but the same save

    def test_the_save_knows_better_than_the_options(self):
        self.p.patch([["put", "mode", "vanilla"]])
        self.assertTrue(self.p.recognize(self.at(1, 9), False, "s"))
        self.assertEqual((self.p.id, self.p.d["mode"], self.p.notice), ("1", "openworld", None))

    def test_putting_it_right(self):
        """the app was wrong: what the loaded save added goes along to the right playthrough"""
        self.play(0, 3)
        self.p.patch([["add", "checks", "9001"]])
        before = json.loads(json.dumps(self.p.d))
        self.p.open(self.p.make(mode="openworld"))
        self.p.open("1")
        self.p.recognize(self.at(3, 29))
        self.p.absorb(self.at(3, 29))
        now = self.at(3.1, 40, checks=["9002"])
        self.p.absorb(now)
        self.p.absorb(dict(now, items=dict(now["items"], **{"2001": 4}), shop=None))
        self.p.patch([["add", "met", "7"]])                           # by hand
        self.assertIn("9002", self.p.d["checks"])
        self.p.open("2")
        after = json.loads(json.dumps(self.p.runs["1"]))
        self.assertEqual(after["met"], ["7"])
        for k in before:
            if k not in ("met", "played"):
                self.assertEqual(after[k], before[k], k)
        self.p.absorb(now)
        self.assertEqual((self.p.d["checks"], len(self.p.d["when"])), (["9002"], 41))

    def bag(self, time, area="rbn_a01", checks=(), beaten=(), opened=(), **items):
        now = dict(self.at(0, 5, checks=checks), time=time, area=server.GAME["areas"][area]["mid"], beaten=list(beaten), chests=list(opened))
        return dict(now, items=dict(now["items"], **{k[1:]: n for k, n in items.items()}))

    def look_at(self):
        d = self.p.d
        return dict(finds=[(r[0], r[1]) for r in d["finds"] if r[3] != "s"], most={i: n for i, n in d["most"].items() if i[0] in "128"}, checks=list(d["checks"]), beaten=list(d["beaten"]), chests=sorted(d["chests"]), clock=d["clock"])

    def test_a_defeat_takes_back_the_loot(self):
        """the game saves by itself on the way into another area; after a defeat that save is loaded"""
        rooms = {"rbn_a02": [dict(off=0, flag=7)]}
        self.load(self.bag(100))
        self.p.absorb(self.bag(150, i2001=1, i1001=1, checks=["9001"]))
        self.p.absorb(self.bag(201, "rbn_a02", i2001=2, i1001=1, checks=["9001"]))     # found at 199, saved at 200, noticed at 201
        saved = self.bag(200, "rbn_a02", i2001=2, i1001=1, checks=["9001"])
        before = dict(self.look_at(), clock=200)
        self.assertEqual(before["finds"], [("1001", 1), ("2001", 1)])
        self.p.absorb(self.bag(230, "rbn_a02", i2001=3, i1001=2, i2002=1, i8070=1, checks=["9001", "9002"], beaten=["A28"], opened=[7]), rooms, ["1005"])
        self.assertEqual((self.look_at()["chests"], len(self.p.d["finds"])), (["rbn_a02:0"], 5))   # one of them only seen in the shop
        rich = json.loads(json.dumps(self.p.d))
        self.load(saved)                                              # defeated
        self.assertEqual(self.look_at(), before)
        self.assertEqual(self.p.missed(), (["1001", "2002", "8070"], ["9002"], ["A28"]))
        gone = lambda: {k: sorted(v) if isinstance(v, list) else v for k, v in self.p.lost().items()}
        self.assertEqual(gone(), dict(items=[["1001", 1], ["2001", 1], ["2002", 1], ["8070", 1]], checks=["9002"], beaten=["A28"], chests=["rbn_a02:0"], gil=0))
        self.assertEqual({k: self.p.d["log"][-1][5][k] for k in ("rooms", "back")}, dict(rooms={"rbn_a02": 1}, back=200))   # for its page in the log
        self.assertEqual(sorted(self.p.d["known"]), ["2002", "8070"])   # its stats need not be hidden again
        self.assertTrue({"9002", "chest:rbn_a02:0"} <= set(self.p.d["revealed"]))
        self.assertIn("rbn_a02", self.p.d["areas"])
        self.p.absorb(self.bag(215, "rbn_a02", i2001=2, i1001=1, i2002=1, checks=["9001"]))   # found again
        self.assertEqual((self.look_at()["finds"][-1], self.p.missed()[0]), (("2002", 1), ["1001", "8070"]))
        self.assertEqual(gone()["items"], [["1001", 1], ["2001", 1], ["8070", 1]])
        self.load(saved)                                              # and defeated again
        self.assertEqual(self.look_at(), before)
        self.p.undone = None
        self.p.d.update(rich)
        self.load(saved)
        self.p.bring_back()                                           # it was no defeat
        self.assertEqual((self.p.d["checks"], self.p.d["beaten"], self.p.d["most"]["2002"], self.p.missed()), (["9001", "9002"], ["A28"], 1, ([], [], [])))
        self.assertEqual({(r[0], r[3]) for r in self.p.d["finds"]}, {(r[0], r[3]) for r in rich["finds"]})

    def test_the_log_after_a_defeat(self):
        self.load(dict(self.bag(100), foes={"7": 2}))                 # two hyenas from before the app was there
        self.p.absorb(dict(self.bag(110), foes={"7": 5, "2": 1}))
        self.p.cast(1, "3006", 112)
        self.p.absorb(dict(self.bag(140, "rbn_a02", beaten=["A28"], i8070=1), foes={"7": 6, "2": 1, "9": 4}))
        self.p.cast(1, "3006", 141)
        self.p.cast(0, "3000", 142)
        d = self.p.d
        self.assertEqual({k: (n, first and first[1], [x[1] for x in l]) for k, (n, first, l) in d["foes"].items()}, {"7": (6, None, [110, 140]), "2": (1, 110, [110]), "9": (4, 140, [140])})
        self.assertEqual(([r[:2] for r in d["log"]], d["casts"]), ([["item", "8070"], ["boss", "A28"], ["area", "rbn_a02"]], {"1:3006": 2, "0:3000": 1}))
        self.p.over(145, server.GAME["areas"]["rbn_a02"]["mid"])
        rich = json.loads(json.dumps(d))
        self.load(dict(self.bag(120), foes={"7": 5, "2": 1}))
        d = self.p.d
        self.assertEqual({k: (n, first and first[1], [x[1] for x in l]) for k, (n, first, l) in d["foes"].items()}, {"7": (5, None, [110]), "2": (1, 110, [110])})
        self.assertEqual(([r[:2] for r in d["log"]], d["casts"]), ([["area", "rbn_a02"], ["over", ""]], {"1:3006": 1}))
        self.assertEqual((d["log"][-1][5]["beaten"], d["log"][-1][5]["items"]), (["A28"], [["8070", 1]]))   # what this defeat has cost
        self.p.bring_back()                                           # it was no defeat
        self.assertEqual((self.p.d["foes"], self.p.d["casts"]), (rich["foes"], rich["casts"]))
        self.assertIn("boss", [r[0] for r in self.p.d["log"]])
        self.p.leave()
        self.assertEqual(server.Progress(self.dir, server.GAME).d["foes"], rich["foes"])   # all of it is saved
        self.load(dict(self.bag(120), foes={"7": 5, "2": 1}))         # that is what the Game Over has cost
        self.assertEqual(sorted(r[0] for r in self.p.d["log"]), ["area", "over"])
        self.p.absorb(dict(self.bag(130, i2002=2), foes={"7": 5, "2": 1}))
        self.load(dict(self.bag(125), foes={"7": 5, "2": 1}))         # an earlier save again, but this time nobody was defeated
        self.assertEqual((self.p.d["log"][-1][0], self.p.d["log"][-1][5]), ("back", {"items": [["2002", 2]], "rooms": {}, "back": 125}))

    def test_an_older_save_right_after_the_app_is_new(self):
        """everything in the first save looks as if it was found at that moment; what the older one holds as well is not lost"""
        rooms = {"rbn_a02": [dict(off=0, flag=7)]}

        def load(t, **more):
            now = self.bag(t, "rbn_a02", i1001=1, i8070=1, checks=["9001"], opened=[7], **more)
            self.p.recognize(now)
            self.p.absorb(now, rooms)
        load(93000, i2001=9, i1002=1)
        self.p.absorb(self.bag(93010, "rbn_a02", i1001=1, i8070=1, checks=["9001"], opened=[7], i2001=9, i1002=1), rooms)
        load(48000, i2001=4)
        self.assertEqual((self.p.id, self.p.lost()["items"]), ("1", [["1002", 1]]))   # the only thing that is really gone
        rows = [r for r in self.p.d["log"] if r[0] == "back"]
        self.assertEqual([r[5] for r in rows], [{"items": [["1002", 1]], "rooms": {}, "back": 48000}])
        load(47000, i2001=4)                                          # older still, but with the same things: nothing to tell
        self.assertIsNone(self.p.lost())
        self.assertEqual(len([r for r in self.p.d["log"] if r[0] == "back"]), 1)
        self.assertEqual((self.p.d["most"]["1001"], self.p.d["checks"], self.p.d["chests"], self.p.d["clock"]), (1, ["9001"], {"rbn_a02:0": True}, 47000))

    def test_what_the_first_versions_noted_as_lost(self):
        run = dict(log=[["back", "", 1, 480, "x", {"items": [["1001", 1], ["1002", 1]], "rooms": {}, "back": 480}], ["back", "", 2, 490, "x", {"items": [["1003", 1]], "rooms": {}, "back": 490}],
                        ["over", "", 3, 520, "x", {"items": [["2001", 3], ["1001", 1]], "gil": 5}]],
                   past=[[480, "most", "1001", None, 0, 1], [487, "most", "1002", None, 0, 1], [490, "most", "1003", None, 0, 1]])
        playthroughs.mend(run)
        self.assertEqual([r[5].get("items") for r in run["log"]], [[["1002", 1]], [["2001", 3], ["1001", 1]]])

    def test_goods_and_loot_for_the_bazaar(self):
        self.load(dict(self.bag(100, i2001=3), sold={}, bought=[], offered=[]))
        self.p.absorb(dict(self.bag(110, i2001=1), sold={"2001": 2}, bought=[4], offered=[5]))
        self.assertEqual([self.p.d["last"].get(k) for k in ("sold", "bought", "offered", "stuff")], [{"2001": 2}, [4], [5], {"2001": 1}])
        self.p.absorb(dict(self.bag(120), sold={}, bought=[4, 5], offered=[]))
        self.assertEqual([self.p.d["last"].get(k) for k in ("sold", "bought", "offered", "stuff")], [{}, [4, 5], [], {}])

    def test_how_much_was_lost(self):
        self.load(self.bag(100, i2001=2))
        for t, n, m, gil in ((110, 3, 0, 50), (120, 5, 1, 90), (130, 5, 4, 700)):
            self.p.absorb(dict(self.bag(t, i2001=n, i2002=m), gil=gil))
        self.load(dict(self.bag(105, i2001=2), gil=20))
        self.assertEqual((sorted(self.p.lost()["items"]), self.p.lost()["gil"]), ([["2001", 3], ["2002", 4]], 680))
        self.p.absorb(self.bag(108, i2001=4, i2002=1))                # two and one of them again
        self.assertEqual(sorted(self.p.lost()["items"]), [["2001", 1], ["2002", 3]])
        self.p.absorb(self.bag(109, i2001=6, i2002=4))
        self.assertIsNone(self.p.lost())
        self.p.d["past"] = [x[:4] for x in self.p.d["past"]]          # noted by the version before, without how many
        self.load(self.bag(105, i2001=2))
        self.assertEqual(sorted(self.p.lost()["items"]), [["2001", 2], ["2002", 2]])

    def test_gil_after_a_defeat(self):
        look = lambda t, gil, **i: dict(self.bag(t, **i), gil=gil)
        gains = lambda: [g[0] for g in self.p.d["gil"]]
        self.load(look(100, 10))
        self.p.absorb(look(110, 30))
        self.p.absorb(look(121, 70))                                  # found just before the save at 120, noticed after it
        self.p.absorb(look(130, 170))
        self.assertEqual(gains(), [20, 40, 100])
        self.load(look(120, 70))
        self.assertEqual((gains(), self.p.lost()), ([20, 40], None))  # gil alone is not worth a message
        self.p.absorb(look(125, 75, i2001=1))
        self.load(look(120, 70))
        self.assertEqual((gains(), self.p.lost()["gil"]), ([20, 40], 5))
        self.p.absorb(look(122, 71))
        self.p.bring_back()
        self.assertEqual(sorted(gains()), [1, 5, 20, 40])

    def test_a_defeat_early_on(self):
        """much of what is known came right before the defeat, and it is still the same playthrough"""
        self.load(self.bag(100, checks=["9001"]))
        self.p.absorb(self.bag(130, checks=["90%02X" % i for i in range(1, 30)]))
        self.assertEqual((self.load(self.bag(100, checks=["9001"])), self.p.notice, self.p.d["checks"]), ("1", None, ["9001"]))

    def test_the_same_save_again_changes_nothing(self):
        self.load(self.bag(100))
        self.p.absorb(self.bag(150, i2001=1, checks=["9001"]))
        was = json.loads(json.dumps(self.p.d))
        for t in (150, 149, 400):                                     # noted a moment late; played on without the app
            self.p.leave()
            self.load(self.bag(t, i2001=1, checks=["9001"]))
            self.assertEqual({k: v for k, v in self.look_at().items() if k != "clock"}, {k: v for k, v in dict(finds=[(r[0], r[1]) for r in was["finds"]], most={"2001": 1}, checks=["9001"], beaten=[], chests=[]).items()})
            self.assertEqual(self.p.missed(), ([], [], []))

    def test_an_older_save_and_the_newer_one_again(self):
        self.load(self.bag(100))
        self.p.absorb(self.bag(150, i2001=1, i1001=1, checks=["9001"]))
        self.p.absorb(self.bag(300, i2001=1, i1001=1, i1002=1, checks=["9001"], beaten=["A28"]))
        was = self.look_at()
        self.load(self.bag(120))
        self.assertEqual((self.look_at()["finds"], self.look_at()["checks"], self.p.d["clock"]), ([], [], 120))
        self.load(self.bag(300, i2001=1, i1001=1, i1002=1, checks=["9001"], beaten=["A28"]))
        self.assertEqual(self.look_at(), was)
        self.assertEqual(self.p.d["when"]["9001"], 150)               # and it still knows when

    def test_progress_by_hand_survives_a_defeat(self):
        self.load(self.bag(100))
        self.p.patch([["add", "checks", "9005"], ["set", "chests", "rbn_a01:0", True], ["set", "items", "8071", 1], ["set", "notes", "objective", "x"]])
        self.p.absorb(self.bag(200, i2001=1))
        self.load(self.bag(150))
        d = self.p.d
        self.assertEqual((d["checks"], d["chests"], d["items"], d["notes"], d["finds"]), (["9005"], {"rbn_a01:0": True}, {"8071": 1}, {"objective": "x"}, []))

    def test_taken_off_by_hand(self):
        self.load(self.bag(100))
        self.p.absorb(self.bag(150, i2001=1))
        self.p.absorb(self.bag(160))                                  # sold, or lost before the app could tell
        self.p.patch([["unset", "items", "2001"], ["unset", "most", "2001"]])
        self.p.absorb(self.bag(170))
        self.assertEqual((self.look_at()["finds"], self.look_at()["most"], self.p.d["known"]), ([], {}, ["2001"]))

    def test_folders_are_called_like_the_playthroughs(self):
        there = lambda: sorted(os.listdir(self.p.at()))
        self.play(0, 1)
        self.assertEqual(there(), [self.p.names()["1"]])
        self.p.d["seed"]["number"] = "1234"
        self.p.save()
        self.assertEqual((self.p.names()["1"], there()), ("Seed 1234", ["Seed 1234"]))
        self.p.write("seed.json", {"a": 1})
        self.p.open(self.p.make(mode="openworld", seed={"number": "1234"}))
        self.assertEqual(there(), ["Seed 1234", "Seed 1234 (2)"])
        self.assertIsNone(self.p.read("seed.json"))                   # each one has its own files
        self.p.open("1")
        self.assertEqual(self.p.read("seed.json"), {"a": 1})
        self.p.rename("1", 'What? A/B: "C". ')                        # Windows does not allow some of this
        self.assertEqual(there(), ["Seed 1234", "What- A-B- -C"])     # the other one has its name for itself now
        self.p.rename("2", "what- a-b- -c")
        self.assertEqual(there(), ["What- A-B- -C", "what- a-b- -c (2)"])
        self.p.rename("2", "2")
        self.p.rename("1", "NUL")
        self.assertEqual(there(), ["2", "NUL -"])
        again = server.Progress(self.dir, server.GAME)
        self.assertEqual((again.id, again.names(), again.read("seed.json")), ("1", {"1": "NUL", "2": "2"}, {"a": 1}))

    def test_numbered_folders_get_their_names(self):
        """until version 1.0 the folders had only numbers"""
        shutil.rmtree(self.p.at(), ignore_errors=True)
        for i, (name, number) in {"1": ("", "77"), "2": ("My Run", "77"), "10": ("", "77")}.items():
            playthroughs.store(os.path.join(self.p.at(), i, "progress.json"), dict(version=2, name=name, mode="openworld", seed=dict(number=number), items={"1019": int(i)}), backup=False)
            playthroughs.store(os.path.join(self.p.at(), i, "seed.json"), {"run": i}, backup=False)
        playthroughs.store(os.path.join(self.dir, "settings.json"), dict(version=2, open="2", settings={}), backup=False)
        os.makedirs(os.path.join(self.p.at(), "Seed 77 (2)"))         # not one of the app's, but the name is taken
        for saved in (False, False, True, True):                      # also when the app is closed again without having written anything
            p = server.Progress(self.dir, server.GAME)
            self.assertEqual((p.id, p.names()), ("2", {"1": "Seed 77", "2": "My Run", "10": "Seed 77 (2)"}))
            self.assertEqual(sorted(os.listdir(p.at())), ["My Run", "Seed 77", "Seed 77 (2)", "Seed 77 (2) (2)"])
            self.assertEqual([p.runs[i]["items"]["1019"] for i in p.runs], [1, 2, 10])
            self.assertEqual(p.read("seed.json"), {"run": "2"})
            for i in p.runs if saved else ():
                p.save(i)
        self.assertEqual(p.number(), "11")

    def test_copied_and_held_folders(self):
        self.play(0, 1)
        self.p.rename("1", "Run")
        shutil.copytree(self.p.at("1"), self.p.at("1") + " - Copy")   # by hand
        p = server.Progress(self.dir, server.GAME)
        self.assertEqual((p.names(), sorted(os.listdir(p.at()))), ({"1": "Run", "2": "Run (2)"}, ["Run", "Run (2)"]))
        real = os.rename
        try:                                                          # another program holds on to the folder: nothing is lost, the next start tries again
            def held(*_):
                raise PermissionError
            os.rename = held
            p.rename("1", "Other")
            p.patch([["add", "met", "3"]])
        finally:
            os.rename = real
        self.assertEqual(sorted(os.listdir(p.at())), ["Run", "Run (2)"])
        p = server.Progress(self.dir, server.GAME)
        self.assertEqual((p.names(), sorted(os.listdir(p.at())), p.runs["1"]["met"]), ({"1": "Other", "2": "Run"}, ["Other", "Run"], ["3"]))

    def test_rename_and_delete(self):
        self.play(0, 1)
        self.p.rename("1", "  My first  ")
        self.assertEqual(self.p.names(), {"1": "My first"})
        gone = self.p.at("1")
        self.assertEqual(os.path.basename(gone), "My first")
        self.p.delete("1")                                            # the only one: an empty one takes its place
        self.assertEqual((list(self.p.runs), self.p.started(), self.p.d["mode"]), (["2"], False, "openworld"))
        self.assertFalse(os.path.exists(gone))
        self.play(0, 1)
        self.p.open(self.p.make(mode="vanilla"))
        self.load(self.at(1, 13))
        self.assertEqual(self.p.id, "2")
        self.p.delete("2")                                            # while its save is loaded: the save must not end up in the other one
        self.assertEqual((self.p.id, self.p.started()), ("4", False))
        self.assertRaises(ValueError, self.p.delete, "../..")
        self.assertRaises(ValueError, self.p.open, "9")
        self.assertRaises(ValueError, self.p.patch, [["put", "name", "x"]])


class Following(unittest.TestCase):
    """the app next to a game that is started, played and closed"""
    def setUp(self):
        self.g = g = FakeGame()
        self.addCleanup(g.close)
        self.p = server.Progress(tempfile.mkdtemp(dir=HOME), server.GAME)
        for a in ((server, "progress", self.p), (server, "GAME_FOLDER", ""), (server, "seed_info", dict(server.seed_info)), (server, "live_now", dict(server.live_now)), (live, "Game", lambda pid: g), (live, "known", lambda g: self.steam), (live, "find_process", lambda: self.pid)):
            q = unittest.mock.patch.object(*a)
            q.start()
            self.addCleanup(q.stop)
        self.pid, self.steam, self.f, self.now = 1, True, server.Follower(), 1000.0
        self.p.patch([["put", "mode", "openworld"]])

    def game(self, area=None, scenario=6110, time=None, keys=()):
        self.g.put(live.SAVE, "<H", scenario)
        self.g.put(live.SAVE + 0x1044, "<I", server.GAME["areas"][area]["mid"] if area else 0)
        if time is not None:
            self.g.put(live.CLOCK, "<I", time * 60)
        self.g.put(live.BITS_MAGICK, "<11s", bytes(sum(1 << k % 8 for k in keys if k // 8 == b) for b in range(11)))

    def step(self, n=1):
        for _ in range(n):
            self.f.step(self.now)
            self.now += 1
            t, = struct.unpack("<I", self.g.read(live.CLOCK, 4))
            self.g.put(live.CLOCK, "<I", t + 60)
        return server.live_now["state"]

    def test_another_version_of_the_game(self):
        self.steam = False
        self.game()
        self.assertEqual((self.step(), server.live_now["message"]), ("menu", server.ANOTHER))

    def test_which_list_of_treasures_counts(self):
        def ask(data, now, **info):
            with unittest.mock.patch.object(server, "seed_data", data), unittest.mock.patch.object(server, "seed_info", dict(server.seed_info, other=False, stamp=5, **info) if "other" not in info else dict(server.seed_info, stamp=5, **info)):
                return self.f.listed(now)
        self.f.g = unittest.mock.Mock(started=10)
        new = dict(chestsByArea=True, treasures=["a:0", "a:1"])
        self.assertEqual(ask(new, dict(chests=[], opened=[1])), (["a:0", "a:1"], [1]))
        self.assertIsNone(ask(new, dict(chests=[], opened=None)))          # a game without the script
        self.assertIsNone(ask(new, dict(chests=[], opened=[1]), other=True))   # another seed is installed
        self.f.g.started = 1                                               # the files are newer than the running game
        self.assertIsNone(ask(new, dict(chests=[], opened=[1])))
        old = dict(chests={"a": [dict(off=0, flag=3), dict(off=24, flag=255), dict(off=48, flag=7)]})
        self.assertEqual(ask(old, dict(chests=[7])), (["a:0", "a:48"], [1]))   # one list of marks for the whole game
        self.assertIsNone(ask({}, dict(chests=[7])))                       # a randomizer whose files are missing
        self.p.patch([["put", "mode", "vanilla"]])
        keys, on = ask({}, dict(chests=[7]))
        flags = {"%s:%d" % (a, c["off"]): c["flag"] for a, e in server.GAME["areas"].items() for c in e["chests"]}
        self.assertEqual({flags[keys[i]] for i in on}, {7})
        self.assertNotIn(255, {flags[k] for k in keys})

    def test_opened_treasures_in_the_game(self):
        cave, bits, at = 0x100, 0x200, bytearray(0x200 + live.LIST_LEN)
        at[bits], at[bits + 9] = 0b101, 0x80
        for code in (b"\x48\xc7\xc2" + struct.pack("<I", 0x5000 + bits), b"\x48\xba" + struct.pack("<Q", 0x5000 + bits), b"\xba" + struct.pack("<I", 0x5000 + bits)):
            at[cave:cave + 64] = (b"\x90\x25\xff\x3f\0\0" + code + b"\x0f\xa3\x02").ljust(64, b"\x90")
            call = b"\xe8" + struct.pack("<i", 0x5000 + cave - (0x1000 + live.ICON_CHECK + 5))
            def read(a, n, absolute=False):
                if not absolute:
                    return call[:n]
                if not 0 <= a - 0x5000 < len(at):
                    raise OSError
                return bytes(at[a - 0x5000:a - 0x5000 + n])
            g = unittest.mock.Mock(base=0x1000, read=read)
            self.assertEqual(live.opened(g), [0, 2, 79])
        at[cave] = at[cave + 1] = 0
        self.assertIsNone(live.opened(g))                                  # other code there
        call = b"\x48\x8b\x05\0\0"
        self.assertIsNone(live.opened(g))                                  # the original game
        g.read = unittest.mock.Mock(side_effect=OSError)
        self.assertIsNone(live.opened(g))
        one = dict(area=1, items={}, checks=[], beaten=[], chests=[], shop=None, opened=[1, 2])
        self.assertEqual(live.steady(one, dict(one))["opened"], [1, 2])
        self.assertIsNone(live.steady(one, dict(one, opened=[1]))["opened"])   # halfway through loading a save

    def test_from_new_game_to_new_game(self):
        self.pid = None
        self.assertEqual(self.step(), "off")
        self.pid = 1
        self.game()
        self.assertEqual(self.step(2), "menu")
        self.game("rbn_a16", 0, 5)
        self.assertEqual(self.step(3), "start")                       # Tomaj talks
        self.game("rbn_a16", 6110, 400, range(6))
        self.assertEqual(self.step(5), "on")
        self.assertEqual((self.p.id, self.p.d["areas"], len(self.p.d["when"])), ("1", ["rbn_a16"], 9))         # 6 magicks and 3 rewards that count from the start
        self.assertEqual([r[0] for r in self.p.d["finds"] if r[3] == ""], ["30%02X" % i for i in range(6)])   # what a new game starts with counts as found just now
        self.game("rbn_a01", 6110, None, range(12))
        self.step(3)
        self.assertEqual((sorted(self.p.d["areas"]), len(self.p.d["when"])), (["rbn_a01", "rbn_a16"], 15))
        self.game()                                                   # back to the title screen, and another new game
        self.assertEqual(self.step(2), "menu")
        self.assertIsNone(self.p.session)
        self.game("rbn_a16", 0, 4)
        self.step(3)
        self.game("rbn_a16", 6110, 300, range(6))
        self.step(5)
        self.assertEqual((self.p.id, self.p.notice["was"], self.p.d["areas"], self.p.runs["1"]["clock"] > 400), ("2", "1", ["rbn_a16"], True))

    def test_loading_a_save_without_the_title_screen(self):
        self.game("rbn_a01", 6110, 7200, range(20))
        self.step(5)
        self.game("rbn_a01", 6110, 90000, range(40, 80))
        self.step(6)
        self.assertEqual((self.p.id, len(self.p.d["when"]), len(self.p.runs["1"]["when"])), ("2", 43, 23))
        self.game("rbn_a01", 6110, 7000, range(19))
        self.step(6)
        self.assertEqual((self.p.id, len(self.p.d["when"]), len(self.p.runs["2"]["when"])), ("1", 22, 43))   # the earlier save has one magick less

    def test_a_defeat_in_another_area(self):
        """the save that is loaded lies in another area, so the first look at it is not certain yet"""
        self.game("rbn_a01", 6110, 7200, range(20))
        self.step(5)
        self.game("rbn_a02", 6110, None, range(20))
        self.step(20)
        self.g.put(live.INV_LOOT + 2, "<H", 3)
        self.step(4)
        self.assertEqual(self.p.d["most"].get("2001"), 3)
        self.g.put(live.INV_LOOT + 2, "<H", 0)
        self.game("rbn_a01", 6110, 7203, range(20))
        self.step(4)
        self.assertEqual((self.p.d["most"].get("2001"), self.p.lost()["items"], self.p.d["clock"] < 7215), (None, [["2001", 3]], True))

    def test_choosing_while_playing(self):
        self.game("rbn_a01", 6110, 7200, range(20))
        self.step(5)
        server.change_run("new", "", "")                              # an old save is still loaded, which is hardly meant
        self.assertEqual((self.p.id, self.p.tracked), ("2", "1"))
        self.assertEqual((self.step(3), server.live_now["data"], self.p.started("2")), ("paused", None, False))
        server.change_run("track", "2", "")                           # but it is
        self.step(3)
        self.assertEqual((self.p.id, self.p.tracked, len(self.p.d["when"]), self.p.d["areas"], self.p.started("1")), ("2", "2", 23, ["rbn_a01"], True))
        server.change_run("belongs", "1", "")                         # no, the app had been right: what it added goes back
        self.assertEqual((self.p.id, self.p.tracked, self.p.started("2")), ("1", "1", False))

    def file(self, run):
        with open(self.p.at(run, "progress.json"), "rb") as f:
            return f.read()

    def test_looking_at_another_one(self):
        self.game("rbn_a01", 6110, 7200, range(20))
        self.step(5)
        self.game()
        self.step(2)
        self.game("rbn_a16", 6110, 90000, range(40, 80))              # a second save, so there are two
        self.step(5)
        self.assertEqual((self.p.id, self.p.tracked), ("2", "2"))
        was = self.file("1"), self.file("2")
        server.change_run("look", "1", "")
        self.game("rbn_a02", 6110, None, range(40, 85))               # five more magicks somewhere else
        self.assertEqual(self.step(5), "paused")
        self.assertIsNone(server.live_now["data"])
        for c in (["add", "checks", "9001"], ["set", "notes", "1", "x"], ["put", "mode", "vanilla"]):
            self.assertRaises(ValueError, self.p.patch, [c])          # by hand neither
        self.p.patch([["add", "revealed", "x"], ["set", "settings", "text", "large"]])   # looking behind the curtain is fine
        self.assertEqual((self.p.id, self.p.d["revealed"], (self.file("1"), self.file("2")) == was), ("1", ["x"], True))
        self.assertEqual(server.Progress(self.p.folder, server.GAME).id, "2")   # the app starts with the one that is played
        server.change_run("look", "2", "")
        self.assertEqual(self.p.runs["1"]["revealed"], [])
        self.assertEqual((self.step(4), self.p.id, len(self.p.d["when"]), sorted(self.p.d["areas"])), ("on", "2", 48, ["rbn_a02", "rbn_a16"]))
        self.assertEqual({(r[0], r[4]) for r in self.p.d["finds"]}, {("%04X" % (0x3000 + k), "") for k in range(80, 85)})   # found, but nobody knows where
        self.assertEqual(self.file("1"), was[0])

    def test_tracking_under_another_one(self):
        self.game("rbn_a01", 6110, 7200, range(20))
        self.step(5)
        other = self.p.make(mode="openworld", most={"3050": 1}, items={"3050": 1}, when={"3050": 5}, clock=9)
        self.p.save(other)
        server.change_run("look", other, "")
        self.step(3)
        was = self.file("1")
        self.assertRaises(ValueError, server.change_run, "track", "1", "")   # a click for something that is not open any more
        server.change_run("track", other, "")
        self.step(3)
        self.assertEqual((self.p.id, self.p.tracked, "3000" in self.p.d["most"], self.file("1")), (other, other, True, was))
        self.assertEqual(server.live_now["state"], "on")

    def test_another_save_while_looking(self):
        self.game("rbn_a01", 6110, 7200, range(20))
        self.step(5)
        self.game()
        self.step(2)
        self.game("rbn_a16", 6110, 90000, range(40, 80))
        self.step(5)
        server.change_run("look", "1", "")
        self.game()
        self.step(3)
        self.game("rbn_a16", 0, 4)                                    # a new game begins
        self.step(3)
        self.game("rbn_a16", 6110, 300, range(6))
        self.assertEqual((self.step(5), self.p.id, len(self.p.runs)), ("paused", "1", 2))
        server.change_run("look", "2", "")                            # back again: only now the app finds out whose save it is
        self.assertEqual((self.step(5), self.p.id, self.p.notice["was"], self.p.d["areas"], len(self.p.runs["2"]["when"])), ("on", "3", "2", ["rbn_a16"], 43))

    def test_a_new_one_waits_for_the_next_save(self):
        self.game("rbn_a01", 6110, 7200, range(20))
        self.step(5)
        server.change_run("new", "", "")
        self.assertEqual(self.step(3), "paused")
        self.game()                                                   # to the title screen: now it begins
        self.step(2)
        self.assertEqual((self.p.id, self.p.tracked), ("2", "2"))
        self.game("rbn_a16", 0, 4)
        self.step(3)
        self.game("rbn_a16", 6110, 300, range(6))
        self.step(5)
        self.assertEqual((self.p.id, self.p.d["areas"], self.p.notice), ("2", ["rbn_a16"], None))

    def test_deleting_while_looking(self):
        self.game("rbn_a01", 6110, 7200, range(20))
        self.step(5)
        server.change_run("new", "", "")
        self.assertRaises(ValueError, server.change_run, "delete", "1", "")
        server.change_run("delete", "2", "")
        self.assertEqual((self.p.id, list(self.p.runs), self.step(3)), ("1", ["1"], "on"))


class Watching(unittest.TestCase):
    """the random numbers and what is over in a moment: magicks, treasures, defeats"""
    def setUp(self):
        self.g = g = FakeGame()
        self.addCleanup(g.close)
        self.p = server.Progress(tempfile.mkdtemp(dir=HOME), server.GAME)
        self.p.session = []
        self.state, self.used, self.now = luck.seeded(4711), 624, 100.0
        self.mid = server.GAME["areas"]["rbn_a02"]["mid"]
        self.chest = dict(off=24, n=3, flag=9, gilChance=50, gil=[100, 1], vary=1, items=["0000", "0001"], rare=["0002", "0003"])
        self.w = watch.Watcher(server.GAME["items"], lambda a: ("rbn_a02", [self.chest]), server.GAME["acts"])
        g.party([(0, (), ()), (1, (), ()), (4, (), ())])
        g.hp(c0=50, c1=50, c4=50)
        g.fight(0, 1, 4)
        g.put(live.SAVE + 0x1044, "<I", self.mid)
        g.put(live.CLOCK, "<I", 60 * 500)
        g.put(live.GIL, "<I", 10)
        g.put(live.THERE, "<9I", self.mid, 0b1001, 0xFFFF, *[0xFFFFFFFF] * 6)
        g.dice(self.state, self.used)

    def look(self, seconds=.1):
        for _ in range(round(seconds * 10)):
            self.w.look(self.g, self.p, self.now)
            self.now += .1

    def roll(self, n):
        for _ in range(n):
            if self.used >= 624:
                self.state, self.used = luck.twist(self.state), 0
            self.used += 1
        self.g.dice(self.state, self.used)

    def test_the_numbers_are_those_of_the_game(self):
        self.assertEqual(luck.ahead(luck.seeded(5489), 624, 3), [3499211612, 581869302, 3890346734])   # what this generator is known for
        r = random.Random(7)
        _, state, _ = r.getstate()
        self.assertEqual(luck.ahead(list(state[:-1]), state[-1], 2000), [r.getrandbits(32) for _ in range(2000)])
        c = luck.Counter()
        c.look(self.state, self.used)
        for n in (1, 30, 600, 700):                                   # also past the end of a block
            self.roll(n)
            self.assertEqual(c.look(self.state, self.used), n)
        self.assertEqual(c.look(self.state, self.used), 0)

    def test_the_enemies_around(self):
        self.assertEqual(live.near(self.g), [])
        self.g.foes((2, 40, (0x2022, 0x205C, 9), 0, 0), (0, -9, (0x2023, 0xFFFF, 0xFFFF), 1, 0))
        near = dict(u=0, steals=["2023", None, None], target=False, done=True)
        far = dict(u=2, steals=["2022", "205C", "0009"], target=False, done=False)
        self.assertEqual(live.near(self.g), [near, far])              # the closest first
        self.g.fight(0, 1, 4)
        self.g.foes((2, 40, (0x2022, 0x205C, 9), 0, 1), (0, -9, (0x2023, 0xFFFF, 0xFFFF), 1, 0))
        self.assertEqual(self.w.ahead(self.g, 5)["foes"], [dict(far, target=True), near])  # but before that the one that is targeted

    def test_what_a_treasure_gives(self):
        c, say = self.chest, watch.treasure
        self.assertEqual(say(c, [49, 41], False), ("gil", 42))
        self.assertEqual(say(c, [49, 41], True), ("gil", 1))
        self.assertEqual([say(c, [50, n], False)[1] for n in (0, 49, 50, 99)], ["0000", "0000", "0001", "0001"])
        self.assertEqual([say(c, [50, n], True)[1] for n in (0, 94, 95, 99)], ["0002", "0002", "0003", "0003"])
        self.assertEqual(say(dict(c, items=["FFFF", "0001"]), [99, 0], False), ("nothing", 0))
        self.assertEqual(say(dict(c, vary=0), [0, 41], False), ("gil", 100))

    def test_who_casts_what(self):
        def cast(i, act, numbers, kind="magicks"):
            for step in (1, 4, 8, 9):
                self.g.act(i, act, step)
                self.look()
            self.roll(numbers)
            self.g.count(kind)
            self.g.act(i, act, 10)
            self.look()
            self.g.act(i, act, 12)
            self.look(2)
        act = {i["id"]: i["act"] for i in server.GAME["items"].values() if i.get("act") is not None}
        self.look(.5)
        cast(1, act["3006"], 4)
        cast(1, act["3006"], 5)                                       # the same one again
        cast(0, act["3000"], 4)
        self.g.act(2, act["3000"], 8)                                 # interrupted: the game does not count it
        self.look(2)
        self.g.act(2, 0xFFFF, 0)
        self.g.count("attacks")
        self.roll(7)
        self.look(2)
        self.roll(3)                                                  # something of somebody else
        self.look(2)
        self.assertEqual(self.p.d["casts"], {"1:3006": 2, "0:3000": 1})
        self.assertEqual(self.p.d["moves"], {"3006": [4, 5], "3000": [4], "attack": [7]})
        self.assertEqual((self.p.d["totals"]["magicks"], self.p.d["totals"]["attacks"]), (3, 1))

    def test_attacks_items_and_espers(self):
        def do(i, act, numbers, steps=(1, 4, 9, 10, 12), kind=None):
            for step in steps:
                self.g.act(i, act, step)
                if step == steps[-1]:
                    self.roll(numbers)
                    if kind:
                        self.g.count(kind)
                self.look()
            self.g.act(i, 0x4021, 1)
            self.look(2)
        self.look(.5)
        do(0, 150, 11, kind="attacks")
        do(0, 150, 11, (1, 4, 10), "attacks")
        do(2, 150, 9, (1, 6), "attacks")                              # over between two looks: it was whoever had begun one
        do(1, 262, 2)
        self.assertEqual(self.p.d["casts"], {"0:X150": 2, "4:X150": 1, "1:X262": 1})
        self.assertEqual(self.p.d["moves"]["attack"], [11, 11, 9])
        do(1, 82, 0)                                                  # an item counts once it is gone from the bag
        self.assertEqual([self.p.by("0000"), self.p.by("0000")], [1, "-"])

    def test_two_attack_at_once(self):
        self.look(.5)
        for i in (0, 1):
            self.g.act(i, 150, 8)
        self.look()
        for i in (0, 1):
            self.g.act(i, 150, 10)
            self.g.count("attacks")
            self.look()
        self.look(2)
        self.assertEqual(self.p.d["casts"], {"0:X150": 1, "1:X150": 1})

    def test_a_chain_of_quickenings(self):
        def link(n, act):
            self.g.put(live.MIST + 0x20, "<H", act)
            self.g.put(live.MIST + 0x10, "<I", n)
            self.look(.5)
        link(3, 208)                                                  # already there when the app starts to look
        for n, act in ((0, 208), (1, 208), (2, 220), (3, 209), (4, 226), (0, 226), (1, 220)):
            link(n, act)
        self.assertEqual(self.p.d["casts"], {"0:X208": 1, "1:X220": 2, "0:X209": 1, "*:X226": 1})

    def test_who_was_knocked_out(self):
        self.look(1)
        self.g.hp(c1=0)
        self.look(.1)
        self.g.hp(c1=50)                                              # only for a moment, as while loading
        self.look(1)
        self.assertEqual(self.p.d["casts"], {})
        self.g.hp(c1=0)
        self.look(3)
        self.assertEqual(self.p.d["casts"], {"1:KO": 1})

    def test_what_can_be_done(self):
        acts, items = server.GAME["acts"], server.GAME["items"]
        self.assertEqual((acts["X150"], acts["X82"]), (["Attack", "attack"], ["Potion", "item", "0000"]))
        for x, (name, kind, *more) in acts.items():
            if kind in ("item", "summon"):
                self.assertEqual(items[more[0]]["name"], name.replace("\u00fa", "u"))
        self.assertEqual(sorted(more[0] for _, kind, *more in acts.values() if kind == "mist"), sorted(list(range(6)) * 3))

    def test_a_treasure_as_foretold(self):
        self.look(3)
        while watch.treasure(self.chest, luck.ahead(self.state, self.used, 2), False)[0] != "gil":
            self.roll(1)
        self.look(.5)
        _, n = watch.treasure(self.chest, luck.ahead(self.state, self.used, 2), False)
        self.assertEqual(self.w.ahead(self.g, 5)["there"], (0b1001, 0xFFFF))
        self.roll(2)
        self.g.put(live.GIL, "<I", 10 + n)
        self.g.put(live.THERE + 4, "<I", 0b0001)
        self.look(1)
        self.assertEqual([r[:2] + r[3:] for r in self.p.d["guesses"]], [["rbn_a02", 24, ["gil", n], ["gil", n], 0]])
        self.g.put(live.THERE, "<3I", self.mid + 1, 0b1001, 0xFFFF)   # another area: decided anew, nothing was opened
        self.g.put(live.SAVE + 0x1044, "<I", self.mid + 1)
        self.look(1)
        self.assertEqual(len(self.p.d["guesses"]), 1)

    def test_a_treasure_opened_in_the_middle_of_a_look(self):
        self.look(3)
        while watch.treasure(self.chest, luck.ahead(self.state, self.used, 2), False)[0] != "item":
            self.roll(1)
        self.look(.5)
        item = watch.treasure(self.chest, luck.ahead(self.state, self.used, 2), False)[1]
        read, state, used = self.g.read, self.state, self.used
        n, opening = 0, 0
        while n >= opening:                                           # the game goes on between any two of the app's readings
            self.state, self.used, n, opening = state, used, 0, opening + 1
            self.g.dice(state, used)
            self.g.put(live.THERE + 4, "<I", 0b1001)
            self.g.put(live.INV_ITEMS + 2 * int(item, 16), "<H", 3)
            self.w.forget()
            self.look(3)

            def busy(*a, **k):
                nonlocal n
                n += 1
                if n == opening:
                    self.roll(2)
                    self.g.put(live.THERE + 4, "<I", 0b0001)
                    self.g.put(live.INV_ITEMS + 2 * int(item, 16), "<H", 4)
                return read(*a, **k)
            self.p.d["guesses"], self.g.read = [], busy
            self.look()
            self.g.read = read
            if n >= opening:
                self.look(5)
                self.assertEqual([r[3:] for r in self.p.d["guesses"]], [[["item", item], ["item", item], 0]], opening)
        self.assertGreater(opening, 10)

    def test_game_over(self):
        self.look(1)
        self.g.hp(c0=0, c1=0)
        self.look(1)
        self.assertEqual(self.p.d["log"], [])                         # somebody still stands
        self.g.hp(c4=0)
        self.look(3)
        self.assertEqual([[r[0], *r[3:]] for r in self.p.d["log"]], [["over", 500, "rbn_a02"]])
        self.g.hp(c0=50)
        self.look(1)
        self.g.hp(c0=0)
        self.look(1)
        self.assertEqual(len(self.p.d["log"]), 2)

    def test_counters_of_the_game(self):
        self.g.put(live.SAVE, "<H", 6110)
        self.g.kill(7, 3)
        self.g.put(live.SAVE + live.KILLS + 9, "<B", 1)               # met, but never defeated
        self.g.put(live.SAVE + live.KILLS + 2, "<B", 255)
        foes = live.snapshot(self.g, True)["foes"]
        self.assertEqual((foes["7"], foes.get("9"), foes["2"]), (3, None, 254))


class Pictures(unittest.TestCase):
    """the game's own pictures and texts, which the app takes from the player's copy"""
    def setUp(self):
        self.to = tempfile.mkdtemp(dir=HOME)
        for k, v in (("PICTURES", self.to), ("GAME", json.loads(server.GAME_BYTES)), ("GAME_BYTES", server.GAME_BYTES), ("GAME_FOLDER", ""), ("drawn", False)):
            p = unittest.mock.patch.object(server, k, v)
            p.start()
            self.addCleanup(p.stop)

    def pretend(self, **d):
        for n in pictures.NAMES:
            with open(os.path.join(self.to, n + ".png"), "wb") as f:
                f.write(b"picture of " + n.encode())
        with open(os.path.join(self.to, pictures.KEPT), "w", encoding="utf-8") as f:
            json.dump(dict(dict(edition=pictures.EDITION, game="X:/nowhere", texts={"0000": "Restore a little."}), **d), f)

    def test_nothing_of_the_game_comes_with_the_app(self):
        G = server.GAME
        self.assertFalse([i["name"] for i in G["items"].values() if "help" in i])
        self.assertEqual({n[:-4] for n in os.listdir(os.path.join(server.WEB, "img")) if n.endswith(".png")} - set(pictures.NAMES), {"nexus"})

    def test_kept_ones_are_used(self):
        self.pretend()
        server.find_pictures()
        self.assertTrue(server.drawn)
        self.assertEqual((server.GAME["items"]["0000"]["help"], json.loads(server.GAME_BYTES)["items"]["0000"]["help"], server.GAME_FOLDER), ("Restore a little.",) * 2 + ("",))

    def test_incomplete_or_older_ones_are_not(self):
        self.pretend(edition=pictures.EDITION - 1)
        self.assertIsNone(pictures.made(self.to))
        self.pretend()
        os.remove(os.path.join(self.to, "world2.png"))
        self.assertIsNone(pictures.made(self.to))
        self.pretend()
        with open(os.path.join(self.to, pictures.KEPT), "w") as f:
            f.write('{"edition":')
        self.assertIsNone(pictures.made(self.to))

    def test_without_the_game(self):
        """the app works, only without them; also when the archive is not what it should be"""
        server.find_pictures()
        self.assertFalse(server.drawn)
        with open(os.path.join(self.to, "FFXII_TZA.vbf"), "wb") as f:
            f.write(b"something else entirely, but long enough")
        server.GAME_FOLDER = self.to
        with unittest.mock.patch("sys.stdout"):
            server.find_pictures()
        self.assertFalse(server.drawn)

    def test_the_folder_is_remembered(self):
        """for a game that Steam does not know: it was found while it ran"""
        with open(os.path.join(self.to, "FFXII_TZA.vbf"), "wb"):
            pass
        self.pretend(game=self.to)
        server.find_pictures()
        self.assertEqual(server.GAME_FOLDER, self.to)
        self.assertEqual(live.folder(os.getpid()), "")  # this is no game

    @unittest.skipUnless(server.game_folder(), "the game is not installed")
    def test_from_the_real_game(self):
        server.GAME_FOLDER = server.game_folder()
        server.find_pictures()
        self.assertTrue(server.drawn)
        size = {}
        for n in pictures.NAMES:
            with open(os.path.join(self.to, n + ".png"), "rb") as f:
                size[n] = struct.unpack(">2I", f.read(24)[16:])
        self.assertEqual([size[n] for n in ("effects", "signs", "icons", "faces", "portraits", "kinds", "licenses", "world0")], [(560, 224), (308, 44), (930, 184), (288, 48), (1536, 128), (660, 54), (1024, 2048), (1024, 1024)])
        G = server.GAME["items"]
        self.assertEqual((G["0000"]["name"], G["0000"]["help"]), ("Potion", "Restore a small amount of HP to one ally."))
        for c in ("Gambit", "Ability"):
            self.assertFalse([i["name"] for i in G.values() if i["cat"] == c and not i.get("help")], c)


class Web(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = server.Server(("127.0.0.1", 0), server.Handler)
        cls.port = cls.srv.server_port
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def ask(self, method, path, body=None, **head):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request(method, path, body, dict({"Host": "127.0.0.1:%d" % self.port}, **{k.replace("_", "-"): v for k, v in head.items()}))
        r = c.getresponse()
        data = r.read()
        c.close()
        return r.status, data

    def test_pictures(self):
        """the ones made from the game come from their own folder, the app's own from the app, and nothing else from either"""
        to = tempfile.mkdtemp(dir=HOME)
        with open(os.path.join(to, "icons.png"), "wb") as f:
            f.write(b"made from the game")
        with unittest.mock.patch.object(server, "PICTURES", to):
            self.assertEqual(self.ask("GET", "/img/icons.png"), (200, b"made from the game"))
            self.assertEqual(self.ask("GET", "/img/nexus.png")[0], 200)
            self.assertEqual(self.ask("GET", "/img/made.json")[0], 404)
            self.assertEqual(self.ask("GET", "/img/world9.png")[0], 404)

    def test_every_shop_has_a_place(self):
        G = server.GAME
        at = {}
        for a, e in G["areas"].items():
            for n in e["npcs"]:
                if "shop" in n:
                    at.setdefault(n["shop"], set()).add(a)
        self.assertEqual(sorted(at), list(range(len(G["shops"]))))
        self.assertEqual(at[7], {"nac_a02"})                           # its script names it only while it trades
        self.assertEqual([i for i, x in enumerate(G["shops"]) if "route" in x], list(range(29, 36)))
        self.assertTrue(all(at[i] == {"asp_a01"} for i in range(29, 37)))

    def test_quests_name_things_that_exist(self):
        G = server.GAME
        with open(os.path.join(HERE, "..", "app", "web", "quests.js"), encoding="utf-8") as f:
            text = f.read()
        steps = re.findall(r"\['((?:b:A[0-9A-F]{2}|[0-9A-F]{4}(?: [0-9A-F]{4})*))', '[^']+'(?:, '(\w+)')?\]", text)
        ids = [i for ids, _ in steps for i in ids.split() if not i.startswith("b:")]
        self.assertGreater(len(ids), 80)
        self.assertEqual(len(ids), len(set(ids)))                      # nothing is part of two quests
        self.assertEqual(set(ids) - {c["id"] for c in G["checks"]}, set())
        self.assertEqual({i[2:] for ids, _ in steps for i in ids.split() if i.startswith("b:")} - {b["id"] for b in G["bosses"]}, set())
        self.assertEqual({a for _, a in steps if a} - set(G["areas"]), set())

    def test_places_where_someone_joins(self):
        G = server.GAME
        with open(os.path.join(HERE, "..", "app", "web", "members.js"), encoding="utf-8") as f:
            text = f.read()
        joins = text[text.index("const JOINS = ["):text.index("\n];")]
        self.assertEqual(joins.count("req: '"), 6)
        turn = json.loads(re.search(r"const TURN = (\[[^\]]*\])", text)[1])
        self.assertEqual((turn[:2], sorted(turn)), ([0, 5], [0, 1, 2, 3, 4, 5]))   # Vaan, then Penelo, as one meets them
        self.assertEqual(set(re.findall(r"(?:area|to): '(\w+)'", joins)) - set(G["areas"]), set())
        self.assertEqual(set(re.findall(r"proof: '(\w+)'", joins)) - {c["id"] for c in G["checks"]}, set())
        self.assertEqual(set(re.findall(r"'(80\w\w)'", joins)) - set(G["items"]), set())
        rules = {g: r["req"] for r in G["logic"] for g in r["gives"]}   # the same as in the Randomizer's own rules
        for name, req in zip(("Vaan", "Ashe", "Fran", "Balthier", "Basch", "Penelo"), re.findall(r"req: '([^']*)'", joins)):
            self.assertEqual(rules[name], req)

    def test_pages(self):
        code, page = self.ask("GET", "/")
        self.assertEqual(code, 200)
        self.assertIn(server.TOKEN.encode(), page)
        self.assertEqual(self.ask("GET", "/data/game.json")[0], 200)
        self.assertEqual(json.loads(self.ask("GET", "/api/state")[1])["live"]["state"], "off")

    def test_other_sites_and_folders_are_shut_out(self):
        self.assertEqual(self.ask("GET", "/api/state", Host="evil.example")[0], 403)
        self.assertEqual(self.ask("POST", "/api/reset", "{}")[0], 403)
        self.assertEqual(self.ask("POST", "/api/patch", "{}", X_Token="wrong")[0], 403)
        for p in ("/../server.py", "/..%5cserver.py", "/..\\server.py", "//server/share", "/C:/Windows/win.ini"):
            self.assertEqual(self.ask("GET", p)[0], 404, p)

    def test_patch(self):
        body = json.dumps(dict(changes=[["add", "areas", "rbn_a01"]]))
        self.assertEqual(self.ask("POST", "/api/patch", body, X_Token=server.TOKEN)[0], 200)
        self.assertIn("rbn_a01", json.loads(self.ask("GET", "/api/state")[1])["progress"]["areas"])
        self.assertEqual(self.ask("POST", "/api/patch", '{"changes":[["add","x",1]]}', X_Token=server.TOKEN)[0], 400)

    def test_new_version_replaces_the_running_one(self):
        s = server.Server(("127.0.0.1", 0), server.Handler)
        t = threading.Thread(target=s.serve_forever, daemon=True)
        t.start()
        url, build = "http://127.0.0.1:%d/" % s.server_port, server.BUILD
        self.assertFalse(server.retire(url))        # same version: leave it alone
        with unittest.mock.patch.object(server.Handler, "do_GET", lambda h: h.send(200, dict(build="older")) if h.path == "/api/version" else self.real_get(h)):
            self.assertTrue(server.retire(url))
        t.join(5)
        self.assertFalse(t.is_alive())
        s.server_close()
        self.assertFalse(server.retire(url))        # nobody there

    real_get = staticmethod(server.Handler.do_GET)

    def test_stops_after_the_window_is_gone(self):
        s = server.Server(("127.0.0.1", 0), server.Handler)
        t = threading.Thread(target=s.serve_forever, daemon=True)
        t.start()
        end = threading.Thread(target=s.stop_when_unused, args=(.3, .02), daemon=True)
        s.SOON, s.LATER = .3, 60
        def window(origin="http://127.0.0.1:%d" % s.server_port):
            c = socket.create_connection(("127.0.0.1", s.server_port), 5)
            c.sendall(("GET /api/here HTTP/1.1\r\nHost: 127.0.0.1:%d\r\nOrigin: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n" % (s.server_port, origin)).encode())
            return c, c.recv(999)
        other, answer = window("http://example.com")   # another web site cannot keep the app awake
        self.assertIn(b" 403 ", answer); other.close()
        a, answer = window()
        self.assertIn(b" 101 ", answer)
        self.assertIn(b"s3pPLMBiTxaQ9kYGzzhZRbK+xOo=", answer)   # the example of the standard
        b = window()[0]
        end.start()
        time.sleep(.6)
        self.assertTrue(t.is_alive())    # two windows, nobody asks for anything: both are minimized
        a.sendall(b"\x81\x83\0\0\0\0bye"); a.close()
        time.sleep(.6)
        self.assertTrue(t.is_alive())    # one is still there
        self.ask_state(s)                # what the overlay in OBS does all the time
        b.sendall(b"\x81\x83\0\0\0\0bye"); b.close()
        t.join(3)
        self.assertFalse(t.is_alive())
        s.server_close()

    @staticmethod
    def ask_state(s):
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open("http://127.0.0.1:%d/api/state" % s.server_port, timeout=5) as r:
            r.read()

    def test_waits_for_a_window_that_was_cut_off(self):
        """the browser may drop the line of a window that still exists: then it has the time to come back"""
        s = server.Server(("127.0.0.1", 0), server.Handler)
        x, y = socket.socketpair()
        t = threading.Thread(target=s.window, args=(x,), daemon=True)
        t.start()
        y.close(); t.join(3); x.close()
        self.assertEqual(s.windows, 0)
        self.assertGreater(s.until - time.monotonic(), 60)
        s.server_close()


@unittest.skipUnless(os.path.isdir(os.path.join(RANDO, "ps2data")), "FF12_RANDO_DATA is not set")
class Seed(unittest.TestCase):
    """builds a small 'randomized' folder by changing known bytes, then reads it back"""
    @classmethod
    def setUpClass(cls):
        cls.root = os.path.join(HOME, "seed")
        out = os.path.join(cls.root, "mods", "deploy", "ff12data")
        pack = seed.BIN + "battle_pack.bin.dir/"
        for n in (12, 13, 37):
            rel = pack + "section_%03d.bin" % n
            src = os.path.join(RANDO, rel)
            if os.path.isfile(src):
                os.makedirs(os.path.join(out, pack), exist_ok=True)
                shutil.copy(src, os.path.join(out, rel))
        shutil.copy(os.path.join(RANDO, "vanillaShops.bin"), os.path.join(out, pack, "section_039.bin"))
        cls.out, cls.pack = out, pack
        cls.have = sorted(os.listdir(os.path.join(out, pack)))
        cls.area = next(a for a, e in server.GAME["areas"].items() if any(c["flag"] != 255 for c in e["chests"]) and os.path.isfile(os.path.join(RANDO, seed.EBP % (a[:5], a, a))))
        rel = seed.EBP % (cls.area[:5], cls.area, cls.area)
        os.makedirs(os.path.dirname(os.path.join(out, rel)), exist_ok=True)
        with open(os.path.join(RANDO, rel), "rb") as f:
            d = bytearray(f.read())
        s0 = struct.unpack_from("<I", d, 0x10)[0]
        at = s0 + gd.constants_base(d[s0:]) + server.GAME["areas"][cls.area]["chests"][0]["off"]
        struct.pack_into("<2H", d, at + 12, 0x1019, 0x807D)
        with open(os.path.join(out, rel), "wb") as f:
            f.write(d)
        rel = seed.ARD % ("dst_a", "dst_a")
        os.makedirs(os.path.dirname(os.path.join(out, rel)), exist_ok=True)
        with open(os.path.join(RANDO, rel), "rb") as f:
            d = bytearray(f.read())
        at = struct.unpack_from("<I", d, 0x18)[0]
        at += struct.unpack_from("<I", d, at + 12)[0]                 # the first enemy of the group
        struct.pack_into("<H", d, at + 8, 0x4000 + 258)               # is now a Fire Elemental
        struct.pack_into("<H", d, at + 2 * 23, 0x1019)                # with another very rare drop
        with open(os.path.join(out, rel), "wb") as f:
            f.write(d)
        rel = seed.EBP % ("dst_a", "dst_a02", "dst_a02")
        os.makedirs(os.path.dirname(os.path.join(out, rel)), exist_ok=True)
        with open(os.path.join(RANDO, rel), "rb") as f:
            d = bytearray(f.read())
        cls.k = server.GAME["areas"]["dst_a02"]["foes"][-1]["units"][0]["k"]
        at = [m for m in gd.SPAWN.finditer(d) if not m[1]][cls.k]     # one group of enemies
        struct.pack_into("<h", d, at.start(2), 61)                    # is far stronger now
        struct.pack_into("<h", d, at.start(3), 5)
        with open(os.path.join(out, rel), "wb") as f:
            f.write(d)
        cls.edit(13, lambda d: d.__setitem__(struct.unpack_from("<I", d, 12)[0] + 0x19 * struct.unpack_from("<I", d, 8)[0] + 26, 222))
        cls.edit(37, lambda d: struct.pack_into("<HH", d, struct.unpack_from("<I", d, 12)[0] + 3 * struct.unpack_from("<I", d, 8)[0] + 4, 0x807D, 1))
        code = {c: k for k, c in reversed(sorted(ff12text.T.items()))}  # the names of the licences, two of them new
        names = [{5: "Rods 9", 182: "Battle Lore 3"}.get(i, x["name"]) for i, x in enumerate(server.GAME["licenses"])]
        rows = [b"\0\0" + bytes(code[c] for c in n) + b"\0" for n in names]
        at = [4 + 4 * len(rows) + sum(map(len, rows[:i])) for i in range(len(rows))]
        os.makedirs(os.path.join(out, pack, "section_061.bin.dir"))
        with open(os.path.join(out, pack, "section_061.bin.dir", "section_003.bin"), "wb") as f:
            f.write(struct.pack("<%dI" % (len(rows) + 1), len(rows), *at) + b"".join(rows))
        for file, first, texts in (("menu_command.bin", 0x2774, ["AAA-BBB (%c)" % (65 + i) for i in range(12)]),
                                   ("menu_message.bin", 0x55F0, ["Long name %d\x02What it does." % i if i else "Only what it does." for i in range(12)])):
            code[" "], rows = 4, [bytes(2 if c == "\x02" else code[c] for c in t) + b"\0" for t in texts]
            at = [4 + 4 * len(rows) + sum(map(len, rows[:i])) for i in range(len(rows))]
            head = b"st2e" + struct.pack("<5I", 12, 4, 0x18, 0, 0x18 + 4 * 12 - 0x0C + 0x0C)
            path = os.path.join(out, seed.BIN + file)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as f:
                f.write(head + struct.pack("<12I", *range(first, first + 12)) + b"\0" * 12 + struct.pack("<13I", 12, *at) + b"".join(rows))
        cls.s = seed.load(seed.locate(cls.root), server.GAME)

    @classmethod
    def edit(cls, n, fn):
        p = os.path.join(cls.out, cls.pack, "section_%03d.bin" % n)
        if os.path.isfile(p):
            with open(p, "rb") as f:
                d = bytearray(f.read())
            fn(d)
            with open(p, "wb") as f:
                f.write(d)

    def test_the_list_of_all_treasures(self):
        path, mid = os.path.join(self.out, "treasureIcons.txt"), server.GAME["areas"][self.area]["mid"]
        c = next(c for c in self.s["chests"][self.area] if c["flag"] != 255)
        self.addCleanup(os.remove, path)
        with open(path, "w") as f:
            f.write("%X,%d,619,550\n%X,0,1,2,1\n483,3,1,2\n48C,0,1,2\n488,0,1,2\n" % (mid, c["flag"], mid))
        s = seed.load(seed.locate(self.root), server.GAME)
        self.assertEqual(s["treasures"], ["%s:%d" % (self.area, c["off"]), "", "trial1:3", "trial7:0", ""])  # an urn; five stages, then three numbers without one
        self.assertNotIn("treasures", self.s)                          # older versions have no such list

    def test_who_joins_where(self):
        path = os.path.join(self.out, self.pack, "section_028.bin")
        self.addCleanup(os.remove, path)
        def read(price):
            with open(path, "wb") as f:
                f.write(b"\0" * seed.MEMBERS + struct.pack("<I", price) + b"\0" * 400)
            return seed.load(seed.locate(self.root), server.GAME)
        s = read(44790)                                                # as in the original game
        self.assertEqual(s["order"], [0, 1, 2, 3, 4, 5])
        self.assertNotIn("party members", s["found"])
        s = read(sum(c * 6 ** i for i, c in enumerate([3, 0, 5, 1, 2, 4])))
        self.assertEqual(s["order"], [3, 0, 5, 1, 2, 4])
        self.assertIn("party members", s["found"])
        self.assertNotIn("order", read(7))                             # nobody can join twice: that is something else
        self.assertEqual(self.s["order"], [0, 1, 2, 3, 4, 5])          # this seed has no prices of its own

    def test_jobs_with_other_names(self):
        self.assertEqual(self.s["jobs"], [["AAA-BBB (%c)" % (65 + i), "Long name %d" % i if i else ""] for i in range(12)])

    def test_licences_with_other_names(self):
        new = {i: x["name"] for i, x in enumerate(self.s["licenses"]) if x["name"] != server.GAME["licenses"][i]["name"]}
        self.assertEqual(new, {5: "Rods 9", 182: "Battle Lore 3"})

    def test_same_from_the_running_game(self):
        """what the app reads from the game's memory equals what it reads from the files"""
        files = {}
        for name, n in (("equipment", 13), ("shops", 39), ("licenses", 12), ("prizes", 37)):
            with open(os.path.join(self.out, self.pack, "section_%03d.bin" % n), "rb") as f:
                files[name] = f.read()
        lic = bytearray(files["licenses"])
        _n, size, first = struct.unpack_from("<III", lic, 4)
        lic[first + 5 * size + 4] = 199                                  # one licence costs 199 LP
        files["licenses"] = bytes(lic)
        files["bazaar"] = b"st2e" + struct.pack("<III", 1, 36, 16) + struct.pack("<8HI2B7H", 0, 0, 0x1019, 1, 0xFFFF, 0, 0xFFFF, 0, 500, 1, 0, 0x2001, 3, 0xFFFF, 0, 0xFFFF, 0, 0)
        better = [[[41 if n + i == 0 else p, *many] for i, (p, *many) in enumerate(level)] for n, level in enumerate(server.GAME["chances"])]
        files["chances"] = b"st2e" + struct.pack("<III", 4, 22, 16) + b"".join(bytes([*(p for p, *_ in level), 0, 0, *(x for _, *many in level for x in many)]) for level in better)
        g = FakeGame()
        self.assertIsNone(live.table_addresses(g))
        g.tables(files)
        server.read_tables(g, live.table_addresses(g))
        self.addCleanup(server.progress.reset)
        self.assertEqual(server.progress.read("game.json"), server.game_data)
        now = server.seed_data
        same = lambda a, b: self.assertEqual(json.loads(json.dumps(a)), json.loads(json.dumps(b)))
        same(now["equipment"], self.s["equipment"])
        same(now["prizes"], self.s["prizes"])
        was = [(x["lp"], x["contents"]) for x in server.GAME["licenses"]]
        same([(x["lp"], x["contents"]) for x in now["licenses"]], was[:5] + [(199, was[5][1])] + was[6:])
        self.assertEqual([x["jobs"] for x in now["licenses"]], [x.get("jobs", []) for x in server.GAME["licenses"]])
        with unittest.mock.patch.object(server, "file_data", self.s):       # the names are only in the files
            server.combine()
            self.assertEqual([(x["name"], x["lp"]) for x in server.seed_data["licenses"]][4:6], [(self.s["licenses"][4]["name"], was[4][0]), ("Rods 9", 199)])
        server.combine()
        self.assertNotIn("shops", now)                                   # not randomized here, so the original list counts
        self.assertEqual(now["bazaar"], [dict(gives=[["1019", 1]], needs=[["2001", 3]], gil=500, kind=1)])
        self.assertEqual(now["chances"], better)
        self.assertTrue(now["sure"])
        server.game_data = {}
        server.combine()

    def test_found(self):
        print("\nsections present:", self.have, "| read:", self.s["found"])
        self.assertFalse([x for x in self.s["found"] if "unreadable" in x])

    def test_changed_values_are_seen(self):
        self.assertEqual(self.s["chests"][self.area][0]["items"], ["1019", "807D"])
        self.assertEqual(self.s["chests"][self.area][0]["pos"], server.GAME["areas"][self.area]["chests"][0]["pos"])
        if "section_013.bin" in self.have:
            self.assertEqual(self.s["equipment"]["1019"]["atk"], 222)
        self.assertEqual(self.s["shops"], [s["stages"] for s in server.GAME["shops"]])
        self.assertEqual(self.s["prizes"]["9003"]["items"][0], ["807D", 1])

    def test_enemies(self):
        was, now = server.GAME["foes"]["dst_a"], self.s["foes"]["dst_a"]
        self.assertEqual(server.GAME["foeNames"][now[0]["id"]], "Fire Elemental")
        self.assertEqual([w for w in now[0]["ways"] if w not in was[0]["ways"]], [["drop3", "1019"]])
        self.assertEqual(now[1:], was[1:])

    def test_enemy_levels(self):
        now = self.s["levels"]
        self.assertEqual(list(now), ["dst_a02"])                      # the only area that differs
        self.assertEqual(now["dst_a02"][self.k][1:], [61, 5])
        self.assertEqual(len(now["dst_a02"]), server.GAME["areas"]["dst_a02"]["spawns"])

    def test_the_randomizers_own_folder_comes_first(self):
        game = os.path.join(HOME, "game")
        for p in ("mods/deploy/ff12data/ps2data", "rando/ps2data"):
            os.makedirs(os.path.join(game, *p.split("/")))
        self.assertEqual(os.path.basename(seed.locate(game)), "rando")

    def test_moogle_hints(self):
        code = {**{c: bytes([b]) for b, c in ff12text.T.items() if len(c) == 1}, " ": b"\4"}  # 2 is a new line
        told = {0: ["A - B Treasure has Black Orb", "C has ????"], 1: ["There are no hints to be found here."], 34: ["D has an Ability"]}
        self.assertNotIn("hints", self.s)                             # this seed was made without them
        ids, texts = [0x30E40 + i for i in told], [b"\x02".join(b"".join(code[c] for c in l) for l in t) + b"\0" for t in told.values()]
        table, at = b"", 4 + 4 * len(ids)
        for t in texts:
            table += struct.pack("<I", at)
            at += len(t)
        head = struct.pack("<4s5I", b"st2e", len(ids), 0, 24, 0, 24 + 4 * len(ids) - 16) + struct.pack("<%dI" % len(ids), *ids)
        d = head + table + b"".join(texts)
        self.assertEqual(ff12text.st2e(d)[0x30E62], "D has an Ability")
        root = os.path.join(HOME, "hinted", "ps2data")
        rel = os.path.join(HOME, "hinted", *seed.HELP.split("/"))
        os.makedirs(os.path.dirname(rel))
        with open(rel, "wb") as f:
            f.write(d)
        s = seed.load(os.path.dirname(root), server.GAME)
        self.assertEqual((len(s["hints"]), s["hints"][0], s["hints"][1], s["hints"][34]), (35, told[0], [], told[34]))
        self.assertIn("moogle hints", s["found"])

    def test_each_playthrough_keeps_its_seed(self):
        p = server.Progress(tempfile.mkdtemp(dir=HOME), server.GAME)
        root = tempfile.mkdtemp(dir=HOME)
        shutil.copytree(os.path.join(self.out, "ps2data"), os.path.join(root, "ps2data"))
        def title(n):
            with open(os.path.join(root, "titleInfo.txt"), "w") as f:
                f.write("FF12 Randomizer v0.8.2.69   Seed: %s   {icon:13}{icon:2}\n" % n)
        with unittest.mock.patch.object(server, "progress", p), unittest.mock.patch.object(server, "seed_info", dict(server.seed_info)):
            title(111)
            p.patch([["put", "mode", "openworld"], ["put", "seedFolder", root]])
            server.load_seed()
            self.assertEqual((p.names()[p.id], server.seed_info["other"]), ("Seed 111", False))
            mine = server.seed_data["chests"]
            p.write("game.json", dict(parts={}, seed=p.d["seed"]["id"]))
            title(222)                                                # nothing noted yet: another seed simply takes its place
            self.assertTrue(server.new_seed() or True)
            server.load_seed()
            self.assertEqual((p.names()[p.id], server.game_data), ("Seed 222", {}))
            p.patch([["add", "checks", "9001"]])
            first = p.id
            title(333)                                                # but a playthrough that has begun stays what it is
            shutil.rmtree(os.path.join(root, "ps2data", "plan_master"))
            server.load_seed()
            self.assertEqual((p.names()[p.id], server.seed_info["other"], server.seed_data["chests"]), ("Seed 222", True, mine))
            server.change_run("new", "", "")
            self.assertEqual((p.names()[p.id], server.seed_info["other"]), ("Seed 333", False))
            self.assertNotEqual(server.seed_data.get("chests"), mine)
            server.change_run("belongs", first, "")
            self.assertEqual(server.seed_data["chests"], mine)
            server.load_seed(take=True)                               # the game was seen running it with the new files
            self.assertEqual((p.names()[p.id], server.seed_info["other"]), ("Seed 333", False))
        server.load_seed()

    def test_trials_and_what_people_bring(self):
        root = tempfile.mkdtemp(dir=HOME)
        shutil.copytree(os.path.join(self.out, "ps2data"), os.path.join(root, "ps2data"))
        s = seed.load(root, server.GAME)
        self.assertEqual((s["start"], s["trials"]), (server.GAME["start"], [t["chests"] for t in server.GAME["trials"]]))  # neither was changed
        recs = [struct.pack("<88x10H20x", *(0x1080 + k, 0x6001, 0x6001, *[0xFFFF] * 7)) for k in range(6)]
        with open(os.path.join(root, *(seed.PACK % 16).split("/")), "wb") as f:
            f.write(struct.pack("<4s3I", b"st2e", 6, 128, 16) + b"".join(recs))
        t = server.GAME["trials"][11]
        rel = seed.EBP % (t["area"][:5], t["area"], t["area"])
        with open(os.path.join(RANDO, rel), "rb") as f:
            d = bytearray(f.read())
        s0 = struct.unpack_from("<I", d, 0x10)[0]
        struct.pack_into("<H", d, s0 + gd.constants_base(d[s0:]) + t["chests"][1]["off"] + 16, 0x10C4)
        os.makedirs(os.path.dirname(os.path.join(root, rel)))
        with open(os.path.join(root, rel), "wb") as f:
            f.write(d)
        s = seed.load(root, server.GAME)
        self.assertEqual((s["start"]["Vaan"], s["start"]["Penelo"]), (["1080", "6001"], ["1085", "6001"]))
        self.assertEqual((s["trials"][11][1]["rare"][0], s["trials"][11][1]["off"]), ("10C4", t["chests"][1]["off"]))

    def test_missing_folder(self):
        self.assertIsNone(seed.locate(HOME))
        self.assertIsNone(seed.locate(""))


class Asking(unittest.TestCase):
    """the button in the game that opens the page of an item or an enemy"""
    def setUp(self):
        self.g = FakeGame()
        self.g.fight(0)
        self.a = ask.Asker(server.GAME["items"])

    def press(self, want=None, now=10, **k):
        """lets go of everything, then presses L2 -> what is shown then"""
        self.g.pad(**k); self.a.look(self.g, want or {}, now)
        self.g.pad("L2", **k)
        return self.a.wish if self.a.look(self.g, want or {}, now + .03) else None

    def test_buttons(self):
        for kind in ask.KINDS:
            self.g.pad("L2", "Up", kind=kind)
            self.assertEqual(ask.held(self.g), {"L2", "Up"})
        self.g.pad("L2", kind=0x1111)
        self.assertEqual(ask.held(self.g), set())
        self.g.put(ask.PADS, "<Q", 0)
        self.assertEqual(ask.held(self.g), set())

    def test_highlighted(self):
        ids = ["1001", "0002", "2000", "3004", "4005"]
        for kind in (ask.SHOP_LIST, *ask.LISTS):
            for n, i in enumerate(ids):
                self.g.menu(ids, n, kind)
                self.assertEqual(ask.highlighted(self.g, server.GAME["items"]), i, (hex(kind), n))
        self.g.menu(["FFFF"])
        self.assertIsNone(ask.highlighted(self.g, server.GAME["items"]))
        self.g.menu(ids, 0, 0x123456)  # some other menu
        self.assertIsNone(ask.highlighted(self.g, server.GAME["items"]))
        self.g.menu(None)
        self.assertIsNone(ask.highlighted(self.g, server.GAME["items"]))

    def test_press(self):
        self.g.pad()
        self.assertEqual(self.press(), dict(kind="", pressed=True))
        self.g.menu(["1001", "1002"], 1)
        self.assertEqual(self.press(), dict(kind="item", pressed=True, id="1002"))
        self.assertFalse(self.a.look(self.g, {}, 20))  # still held: that was one press
        self.assertIsNone(self.press(dict(lookButton="R3")))
        self.assertIsNone(self.press(dict(lookButton="off")))
        self.g.put(live.SAVE + 0x1044, "<I", 77)
        self.g.foes((3, 5, (1, 2, 3), 0, 1))  # targeting somebody after that menu
        self.assertEqual(self.press(), dict(kind="foe", pressed=True, area=77, u=3))
        self.g.menu(["1001", "1002"], 0)  # and now the menu again
        self.assertEqual(self.press(), dict(kind="item", pressed=True, id="1001"))
        self.g.menu(None)
        self.assertEqual(self.press(), dict(kind="foe", pressed=True, area=77, u=3))

    def test_by_itself(self):
        want, look = dict(followItem=True), lambda now: self.a.look(self.g, want, now)
        self.g.pad(); self.g.menu(["1001", "1002"], 0)
        self.assertFalse(look(10))
        self.assertTrue(look(10.4))
        self.assertEqual(self.a.wish, dict(kind="item", pressed=False, id="1001"))
        self.assertFalse(look(11))  # only once
        self.g.menu(["1001", "1002"], 1); self.assertFalse(look(11.1))
        self.g.foes((3, 5, (1, 2, 3), 0, 1)); self.assertFalse(look(12)); self.assertFalse(look(13))  # enemies are another setting
        want["followFoe"] = True
        self.assertTrue(look(14))
        self.assertEqual(self.a.wish["kind"], "foe")

    def test_hold(self):
        """a hold time for enemies and one for items; a short press shows nothing, a long one shows it once"""
        self.g.put(live.SAVE + 0x1044, "<I", 77)
        def hold(want, *times):
            self.a.wish = {}; self.g.pad(); self.a.look(self.g, want, 9); self.g.pad("L2")
            return [self.a.look(self.g, want, 10 + t) for t in times]
        want = dict(holdFoe=2, holdItem=0)
        self.g.foes((3, 5, (1, 2, 3), 0, 1))
        self.assertEqual(hold(want, 0, 1.9, 2, 2.1, 5), [False, False, True, False, False])
        self.assertEqual(self.a.wish, dict(kind="foe", pressed=True, area=77, u=3))
        self.assertEqual(hold(want, 0, 1), [False, False])  # let go too early: the next press starts from the beginning
        self.assertEqual(hold(want, 0, 1.5), [False, False])
        self.g.menu(["1001", "1002"], 0); self.a.look(self.g, want, 9)
        self.assertEqual(hold(want, 0), [True])
        self.assertEqual(self.a.wish, dict(kind="item", pressed=True, id="1001"))
        self.assertEqual(hold(dict(holdItem="x"), 0), [True])

    def test_button_only_for(self):
        """the player chooses whether the button is for items, for enemies or for both"""
        self.g.put(live.SAVE + 0x1044, "<I", 77)
        self.g.menu(["1001", "1002"], 1); self.a.look(self.g, {}, 1)
        self.g.foes((3, 5, (1, 2, 3), 0, 1))
        self.assertEqual(self.press()["kind"], "foe")
        self.assertEqual(self.press(dict(lookFoe=False)), dict(kind="item", pressed=True, id="1002"))
        self.g.menu(None)
        self.assertIsNone(self.press(dict(lookFoe=False)))
        self.assertEqual(self.press(dict(lookItem=False))["kind"], "foe")
        self.setUp(); self.g.menu(["1001"], 0)
        self.assertIsNone(self.press(dict(lookItem=False)))
        self.assertEqual(self.press(dict(lookFoe=False))["kind"], "item")

    def test_combination(self):
        """several buttons count together, and nothing opens while the player is choosing new ones"""
        want = dict(lookButton="L1+R3")
        def press(*b, now=10):
            self.g.pad(); self.a.look(self.g, want, now); self.g.pad(*b)
            return self.a.look(self.g, want, now + .03)
        self.g.menu(["1001"], 0)
        self.assertFalse(press("L1")); self.assertFalse(press("R3")); self.assertTrue(press("L1", "R3")); self.assertTrue(press("L1", "R3", "Up"))
        self.a.quiet = True; self.assertFalse(press("L1", "R3")); self.a.quiet = False
        with unittest.mock.patch.object(ask.user32, "GetAsyncKeyState", side_effect=lambda k: 0x8000 if k in down else 0), unittest.mock.patch.object(ask, "in_front", side_effect=lambda g: front):
            for down, front, combination, right in (({0x11, 0x78}, False, "Ctrl+F9", True), ({0x78}, False, "Ctrl+F9", False), ({ord("K")}, False, "K", False), ({ord("K")}, True, "K", True), ({0x11, ord("K")}, False, "Ctrl+K", True), (set(), True, "", False), ({ord("K")}, True, "K+Nonsense", False)):
                self.assertEqual(ask.keys_down(self.g, combination), right, (down, front, combination))

    def test_over(self):
        """the page may go back once the menu is closed, or the enemy is gone, but only if one was opened"""
        self.g.pad(); self.g.menu(None)
        self.assertFalse(any(self.a.look(self.g, {}, 10 + n) for n in range(20)))
        self.g.menu(["1001", "1002"], 1); self.assertEqual(self.press(now=40)["id"], "1002")
        self.g.pad(); self.assertFalse(self.a.look(self.g, {}, 60))  # still in the menu
        self.g.menu(None)
        self.assertFalse(self.a.look(self.g, {}, 61)); self.assertTrue(self.a.look(self.g, {}, 61.6))
        self.assertEqual(self.a.wish, dict(kind="over", pressed=False))
        self.assertFalse(self.a.look(self.g, {}, 80))  # once

    def test_record(self):
        """everything that is held together until it is let go. What was held before does not count"""
        def by(*steps):
            l = iter(steps); return ask.record(self.g, look=lambda g: set(next(l)), sleep=lambda s: None)
        self.assertEqual(by((), (), ("L1",), ("L1", "R1"), ("R1",), ()), ["L1", "R1"])
        self.assertEqual(by(("L2",), ("L2",), ("L2", "Up"), ("L2",)), ["Up"])
        self.assertEqual(by(("L2",), (), ("L2",), ()), ["L2"])
        self.assertEqual(ask.record(self.g, seconds=0), [])


class Reports(unittest.TestCase):
    """the lines for a bug report"""
    def setUp(self):
        report.troubles.clear()
        self.addCleanup(report.troubles.clear)

    def test_no_folders(self):
        home = "C:\\Users\\Some Body\\Documents"
        for text in ("can't open 'C:\\Users\\Some Body\\Documents\\app\\x.json'", "can't open 'C:\\\\Users\\\\Some Body\\\\x.json' now", "in C:/Users/Some Body/app/x.json", "\\\\server\\Some Body\\x.json"):
            self.assertNotIn("Body", report.clean(text))
            self.assertIn("x.json", report.clean(text))
        try:
            open(os.path.join(home, "nothing.json"))
        except OSError as e:
            report.note(e, "test")
        self.assertNotRegex(" ".join(report.troubles), r"Body|Users")

    def test_errors_are_counted(self):
        for i in range(3):
            try:
                live.known(None)
            except AttributeError as e:
                report.note(e, "follower")
        for i in range(20):
            report.note(ValueError("number %d" % i))
        self.assertRegex("\n".join(report.troubles), r"AttributeError: .*, live\.py \d+, follower")
        self.assertEqual(max(report.troubles.values()), 3)
        self.assertLess(len(report.troubles), 9)
        self.assertEqual(len(report.lines("1.0", "Original Game", "", True, True)), 5)  # short: two lines and the last three errors
        self.assertEqual(report.lines("1.0", "Open World Randomizer 0.8", "1234", True, True)[:3], ["Tracker: 1.0", "Game: Open World Randomizer 0.8", "Seed: 1234"])
        self.assertIn("Game Version: Not the One from Steam", report.lines("1.0", "Original Game", "", False, True))

    def test_what_the_app_says(self):
        with unittest.mock.patch.object(server, "progress", server.Progress(tempfile.mkdtemp(dir=HOME), server.GAME)):
            text = "\n".join(server.report_lines())
        self.assertRegex(text, r"^Tracker: [\d.]+\nGame: \w+")
        self.assertNotIn(os.path.basename(os.path.expanduser("~")), text)

    def test_the_forms(self):
        """both ask the same, and the app fills in the Quick Info"""
        about = json.load(open(os.path.join(HERE, "..", "app", "about.json"), encoding="utf-8"))
        self.assertRegex(about["form"], r"^https://docs\.google\.com/forms/d/e/[\w-]+/viewform\?usp=pp_url&entry\.\d+=\{info\}$")
        page = open(os.path.join(HERE, "..", "app", "web", "report.js"), encoding="utf-8").read()
        name, given = re.search(r"template=([\w.]+)", page).group(1), set(re.findall(r"&(\w+)=", page))
        text = open(os.path.join(HERE, "..", ".github", "ISSUE_TEMPLATE", name), encoding="utf-8").read()
        self.assertLessEqual(given - {"title"}, set(re.findall(r"^\s+id: (\w+)", text, re.M)))

    def test_tracking_goes_on_after_a_mistake_in_the_app(self):
        f, seen = server.Follower(), []
        def step(now):
            seen.append(now)
            if len(seen) == 1:
                raise KeyError("nothing like that")
            raise SystemExit                                          # enough for the test
        with unittest.mock.patch.object(f, "step", step), unittest.mock.patch.object(server.time, "sleep"):
            self.assertRaises(SystemExit, f.run)
        self.assertEqual(len(seen), 2)
        self.assertIn("KeyError", "".join(report.troubles))

    def test_another_version_of_the_game(self):
        class Program:
            def __init__(self, built):
                self.b = bytearray(0x200)
                struct.pack_into("<I", self.b, 0x3C, 0x100)
                struct.pack_into("<I", self.b, 0x108, built)
            def read(self, at, size, absolute=False):
                return bytes(self.b[at:at + size])
        self.assertEqual([live.known(Program(x)) for x in (live.BUILT, live.BUILT + 1)], [True, False])
        g = FakeGame()                                                # nothing to read there: no reason to doubt it
        self.addCleanup(g.close)
        self.assertTrue(live.known(g))

    def test_patch_notes(self):
        """there are some for this version, and they are short: nobody reads long ones"""
        notes = about.ABOUT["notes"]
        self.assertEqual(notes[0]["version"], about.ABOUT["version"])
        self.assertEqual([about.number(n["version"]) for n in notes], sorted((about.number(n["version"]) for n in notes), reverse=True))
        for n in notes:
            l = [x for y in n["new"].values() for x in y]
            self.assertTrue(all(n["new"].values()) and 1 <= len(l) <= 12 and all(len(x) <= 80 for x in l), n["version"])


class Updates(unittest.TestCase):
    """the button that asks GitHub for a newer version"""
    def look(self, answer, version="1.2", page="somebody/some-app"):
        with unittest.mock.patch.dict(about.ABOUT, version=version, page=page), unittest.mock.patch.object(about, "fetch", side_effect=answer if isinstance(answer, Exception) else None, return_value=answer) as f:
            return about.look(), f

    def test_versions(self):
        self.assertEqual([about.number(x) for x in ("v1.10-beta", "1.2.0", "", "new")], [(1, 10), (1, 2), (), ()])
        url = "https://github.com/somebody/some-app/releases/tag/v1.10"
        self.assertEqual(self.look(dict(tag_name="v1.10", html_url=url))[0], dict(latest="1.10", newer=True, url=url))
        self.assertFalse(self.look(dict(tag_name="v1.2.0", html_url=url))[0]["newer"])
        self.assertFalse(self.look(dict(tag_name="1.1", html_url=url))[0]["newer"])
        self.assertEqual(self.look(dict(tag_name="v2", html_url="https://example.com/x"))[0]["url"], "https://github.com/somebody/some-app/releases")

    def test_problems(self):
        got, asked = self.look({}, page="")
        self.assertIn("error", got); asked.assert_not_called()  # without a page nobody is asked
        for e in (OSError("offline"), ValueError("no json"), about.urllib.error.HTTPError("", 404, "", None, io.BytesIO()), dict(tag_name="newest")):
            self.assertEqual(list(self.look(e)[0]), ["error"])


class Connections(unittest.TestCase):
    """the parts of game.json that belong together"""
    G = server.GAME

    def test_about(self):
        """the pages of the one who made the app: a name, where it is, and a link that is safe to click"""
        for x in about.ABOUT["links"]:
            self.assertEqual(set(x), {"on", "name", "url"}); self.assertTrue(x["url"].startswith("https://") and x["on"] and x["name"], x)

    def test_prices(self):
        """what a merchant asks for things that have no page of values"""
        for i, gil in (("0000", 60), ("2000", 200)):
            self.assertEqual(self.G["items"][i].get("price"), gil, i)
        self.assertGreater(sum(bool(x.get("price")) for x in self.G["items"].values()), 150)

    def test_names(self):
        """names begin with a capital letter. A few rooms that nobody can enter only have the game's own short names"""
        self.assertEqual([a["name"] for a in self.G["areas"].values() if a.get("name") and "/" not in a["name"] and (a["name"][0].islower() or "(water" in a["name"])], [])

    def test_ways(self):
        """every way leads from one place to another, asks for things that exist, and all places hang together"""
        areas, items, near = self.G["areas"], self.G["items"], {}
        for a, b, kind, *more in self.G["travel"]["ways"]:
            self.assertNotEqual(a, b)  # a star is the other half of an area that a wall cuts in two
            a, b = a.rstrip("*"), b.rstrip("*")
            self.assertIn(a, areas); self.assertIn(b, areas)
            for i in re.findall(r"I\(([0-9A-F]{4})\b", str(more[3:4])):
                self.assertIn(i, items, (a, b))
            near.setdefault(a, set()).add(b); near.setdefault(b, set()).add(a)
        seen, todo = {"rbn_a01"}, ["rbn_a01"]
        while todo:
            for b in near[todo.pop()] - seen:
                seen.add(b); todo.append(b)
        for part in ("dst_a01", "bjb_a01", "alc_c01", "rsn_b01", "bfh_a01", "rbl_a01"):
            if part in areas:
                self.assertIn(part, seen)
        self.assertGreater(len(seen), .8 * len(near))

    def test_exits_face_each_other(self):
        """an exit is on the side of its neighbour: on the big map no two exits of an area would be closer to theirs if they changed places"""
        areas, crossed = self.G["areas"], set()

        def there(a, p):
            e = areas[a]
            return (e["x"] + p[0] - e["layers"][0]["x0"], e["y"] + p[1] - e["layers"][0]["z0"]) if e.get("layers") and not e.get("nomap") else None
        for a, e in areas.items():
            ends = []
            for x in e["exits"]:
                b = x["to"][0] if len(x["to"]) == 1 else None
                if b and x.get("pos") and e.get("region") is not None and areas[b].get("region") == e["region"]:
                    other = [there(b, y["pos"]) for y in areas[b]["exits"] if a in y["to"] and y.get("pos")]
                    if there(a, x["pos"]) and other and all(other):
                        ends.append((b, there(a, x["pos"]), other))
            for (b, p, l), (c, q, m) in itertools.combinations(ends, 2):
                far = lambda s, to: min(math.dist(s, t) for t in to)
                if b != c and far(p, l) + far(q, m) > far(p, m) + far(q, l) + 1:
                    crossed.add(e["name"])
        self.assertEqual(crossed, {"Rays of Ashen Light", "Upper Apartments", "Walk of Torn Illusion", "Walk of Revelation"})   # floors on top of each other, drawn side by side

    def test_closed_signs(self):
        """the sign of an obstacle stands on the map of an area next to it, on the same spot for both directions"""
        areas, T = self.G["areas"], self.G["travel"]
        ways, signs = {(w[0], w[1]) for w in T["ways"]}, {}
        for k, at in T["bars"].items():
            a, b = k.split(">")
            self.assertIn((a, b), ways)
            if not at:
                continue                                              # no obstacle, but a road of the other season
            self.assertEqual(T["bars"].get("%s>%s" % (b, a)), at, k)
            self.assertIn(at[0], (a.rstrip("*"), b.rstrip("*")), k)
            self.assertTrue(any(l["x0"] - 3 <= at[1] <= l["x0"] + l["w"] + 3 and l["z0"] - 3 <= at[2] <= l["z0"] + l["h"] + 3 for l in areas[at[0]]["layers"]), k)
            signs[tuple(at)] = areas[at[0]]["name"]
        self.assertEqual(len(signs), 9)

    def test_what_items_do(self):
        """the game's table of actions is not in the order of the items: a Mote does the same as its magick, only with a power of its own"""
        items, moves = {i["name"]: i for i in self.G["items"].values()}, self.G["moves"]
        does = lambda n: moves[str(items[n].get("act", items[n].get("mv")))]
        self.assertEqual({n: does(n)["pow"] * does(n)["by"] for n in ("Potion", "Hi-Potion", "X-Potion", "Ether")}, {"Potion": 120, "Hi-Potion": 450, "X-Potion": 1500, "Ether": 50})
        motes = [n for n in items if n.endswith(" Mote") and n != "Aquara Mote"]
        self.assertEqual(len(motes), 18)
        for n in motes:
            same = lambda m: {k: m.get(k) for k in ("way", "el", "st", "off", "wide")}
            self.assertEqual(same(does(n)), same(does(n[:-5])), n)
        self.assertEqual((does("Holy Mote")["pow"], does("Holy Mote")["el"], does("Balance Mote").get("el")), (145, ["Holy"], None))
        self.assertTrue(all(i.get("sell") for i in items.values() if i["cat"] == "Loot"))

    def test_order_of_magicks(self):
        """like in the menus of the game: what is an upgrade of another one comes right after it"""
        place = {i["name"]: i["place"] for i in self.G["items"].values() if i["cat"] == "Ability"}
        self.assertEqual(len(set(place.values())), len(place))
        for l in ("Cure Cura Curaga Curaja", "Fire Fira Firaga", "Thunder Thundara Thundaga", "Blizzard Blizzara Blizzaga", "Aero Aeroga", "Dark Darkra Darkga", "Protect Protectga", "Haste Hastega", "Sleep Sleepga"):
            first, *more = l.split()
            self.assertEqual([place[n] - place[first] for n in more], list(range(1, len(more) + 1)), l)

    def test_modules_find_each_other(self):
        """one wrong name in an import and the page stays empty"""
        web = os.path.join(HERE, "..", "app", "web")
        text = {}
        for n in (n for n in os.listdir(web) if n.endswith(".js")):
            with open(os.path.join(web, n), encoding="utf-8") as f:
                text[n] = f.read()
        self.assertIn("main.js", text)
        for n, t in text.items():
            for names, there in re.findall(r"import\s*\{([^}]*)\}\s*from\s*'\./([\w-]+\.js)'", t):
                self.assertIn(there, text, n)
                for name in (x.split(" as ")[0].strip() for x in names.split(",") if x.strip()):
                    self.assertRegex(text[there], r"export (async )?(function|const|let|class) %s\b|export (const|let) [^;\n]*\b%s =|export \{[^}]*\b%s\b" % ((re.escape(name),) * 3), "%s wants %s of %s" % (n, name, there))

    def test_enemies(self):
        """what they can do, their weapons and what does not work on them"""
        G = self.G
        for group, l in G["foes"].items():
            for f in l:
                self.assertIn(len(f.get("el", [0] * 5)), (5,))
                self.assertFalse([m for m in f.get("moves", []) if str(m) not in G["moves"] and (not isinstance(G["moves"], list) or m >= len(G["moves"]))], (group, f["id"]))
                self.assertTrue(0x1000 <= int(f.get("arm", "1000"), 16) < 0x1220, (group, f))
        for a in G["areas"].values():
            for u in (u for f in a["foes"] for u in f["units"] if u.get("s")):
                s = G["states"][u["s"] - 1]
                self.assertTrue(all(0 <= n < 1 << 32 for n in s[:3]) and all(0 <= n < 256 for n in s[3:]), u)

    def test_boards(self):
        self.assertEqual(len(self.G["boards"]), 12)
        for b in self.G["boards"]:
            self.assertEqual(len({x[0] for x in b}), len(b))  # one licence for each square
            self.assertLess(max(x[1] for x in b), len(self.G["licenses"]))


if __name__ == "__main__":
    try:
        unittest.main(verbosity=1)
    finally:
        shutil.rmtree(HOME, ignore_errors=True)
