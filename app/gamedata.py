"""Decoders for FF12 battle data. Used by the data builder and by the app (to read a randomized seed)."""
import re, struct

ELEMENTS = ["Fire", "Lightning", "Ice", "Earth", "Water", "Wind", "Holy", "Dark"]


EQUIP_TYPES = ["", "Sword", "Greatsword", "Katana", "Ninja Sword", "Spear", "Pole", "Bow", "Crossbow", "Gun", "Axe", "Hammer", "Dagger", "Rod", "Staff", "Mace",
               "Measure", "Hand-bomb", "Shield", "Light Helm", "Mystic Helm", "Heavy Helm", "Light Armor", "Mystic Armor", "Heavy Armor"] + ["Accessory"] * 8 + [
               "Arrows", "Bolts", "Shot", "Bombs"]


def bits(value, names):
    return [names[i] for i in range(len(names)) if value >> i & 1]


def st2e(d, base=0):
    """a table -> (records, what follows them). In a file its links count from the start of the table; in the running game they are
    memory addresses, so base is the address the table was read from. The other decoders take base for the same reason."""
    n, sz, hd = struct.unpack_from("<III", d, 4)
    hd -= base
    if not 0 < hd <= len(d) or hd + n * sz > len(d):
        raise ValueError("not a table")
    return [d[hd + k * sz:hd + (k + 1) * sz] for k in range(n)], d[hd + n * sz:]


def parse_attribute(r, statuses):
    hp, mp, st, mg, vt, sp, auto, imm, absorb, eimm, half, weak, pot = struct.unpack_from("<HHBBBBIIBBBBB", r, 0)
    o = dict(hp=hp, mp=mp, str=st, mag=mg, vit=vt, spd=sp, auto=bits(auto, statuses), immune=bits(imm, statuses), absorb=bits(absorb, ELEMENTS),
             elemImmune=bits(eimm, ELEMENTS), half=bits(half, ELEMENTS), weak=bits(weak, ELEMENTS), boost=bits(pot, ELEMENTS))
    return {k: x for k, x in o.items() if x}


def parse_equipment(d, statuses, augments, base=0):
    """battle_pack section 13 -> {index: stats}. Index 0x19 is content id 0x1019 (Kotetsu)."""
    recs, tail = st2e(d, base)
    first = base and base + len(d) - len(tail)
    out = {}
    for i, r in enumerate(recs):
        cat, price = r[4], struct.unpack_from("<H", r, 18)[0]
        o = dict(price=price, type=EQUIP_TYPES[cat] if cat < len(EQUIP_TYPES) else "")
        if cat <= 0x11:
            o.update(kind="weapon", range=r[24], atk=r[26], kb=r[27], combo=r[28], evade=r[29], elem=bits(r[30], ELEMENTS), hit=r[31],
                     onhit=bits(struct.unpack_from("<I", r, 32)[0], statuses), ct=r[39])
        elif cat == 0x12:
            o.update(kind="shield", evade=r[24], mevade=r[25])
        elif cat <= 0x20:
            o.update(kind="armor" if cat <= 0x18 else "accessory", **{"def": r[24], "mres": r[25]})
            if r[26] != 0xFF and augments.get(r[26]):
                o["augment"] = augments[r[26]]
        else:
            o.update(kind="ammo", atk=r[26], evade=r[29], elem=bits(r[30], ELEMENTS), hit=r[31], onhit=bits(struct.unpack_from("<I", r, 32)[0], statuses))
        a = struct.unpack_from("<I", r, 40)[0] - first
        if 0 <= a and a + 24 <= len(tail):
            o["bonus"] = parse_attribute(tail[a:a + 24], statuses)
        out[i] = {k: x for k, x in o.items() if x not in ([], {}, None)}
    return out


def parse_shops(d, base=0):
    """battle_pack section 39 -> list of {npc, stages}. Every stage whose condition is met adds its items to the shop.
    stage = [kind, value, [content ids]]; kind "story" (scenario progress), "rank" (clan rank) or "" (always)."""
    _h, count, table0 = struct.unpack_from("<HHI", d, 4)
    out = []
    for i in range(count):
        npc, off = struct.unpack_from("<II", d, table0 - base + i * 8)
        off -= base
        stages = []
        magic, _h, n = struct.unpack_from("<IHH", d, off)
        if magic == 0x164:
            table = struct.unpack_from("<I", d, off + 8)[0] - base
            for c in range(table, table + 8 * n, 8):
                kind, value, lst = struct.unpack_from("<HHI", d, c)
                _m, _k, m, items = struct.unpack_from("<IHHI", d, lst - base)
                stages.append([{2: "story", 3: "rank"}.get(kind, ""), value, ["%04X" % x for x in struct.unpack_from("<%dH" % m, d, items - base) if x != 0xFFFF]])
        out.append(dict(npc=npc, stages=stages))
    return out


RARITY = ["common", "uncommon", "rare", "very rare"]


FOE_STATS = ["cp", "hp", "mp", "str", "mag", "vit", "spd", "eva", "def", "mres", "atk", "lp", "gil", "exp"]  # the order used in "at" and "per"


def foe_stats(r):
    hp, mp = struct.unpack_from("<IH", r, 0x20)
    return [struct.unpack_from("<H", r, 0)[0], hp, mp, *r[0x26:0x2E], r[0x2F], *struct.unpack_from("<2I", r, 0x30)]


def logic_moves(d, at, end):
    """what the battle logic of a zone's enemies can use: for each logic the numbers of the actions its lines name directly"""
    if not at or struct.unpack_from("<H", d, at + 2)[0] != 100:
        return []
    n = struct.unpack_from("<H", d, at)[0]
    offs = [*struct.unpack_from("<%dI" % n, d, at + 4), end - at]
    out = []
    for a, b in zip(offs, offs[1:]):
        out.append([x for q in range(at + a + 0x20, min(at + b, len(d)) - 23, 24) for x in struct.unpack_from("<H", d, q) if x < 0x2000])
    return out


def parse_foes(d):
    """an area group's .ard file -> its enemies in order. Area scripts name them by position in this list.
    Every way to get something is [how, item] or [how, item, key item needed, chance in percent]; how is drop0-3 (common to very rare),
    drop4 (always), steal0-2, poach0-1, and with a key item tome or jar.
    at: the stats at the level the area script gives; per: what every level above that adds. n: the number the game counts its defeats under.
    el: bits of the elements it absorbs, takes half of, is immune to, is weak to and hits harder with; moves: numbers of actions it can use;
    arm: its weapon, enemies have some of their own; air: it flies"""
    kinds, minds, h, _, _, plain, grow = struct.unpack_from("<7I", d, 0x10)
    rows = lambda o: st2e(d[o:])[0] if o and d[o:o + 4] == b"st2e" and any(d[o + 4:o + 8]) else []  # a place without enemies has empty tables
    out = []
    plain, grow = ([foe_stats(r) for r in rows(o)] for o in (plain, grow))
    minds = logic_moves(d, minds, h)
    sorts = rows(kinds)
    kinds = [struct.unpack_from("<H", r, 0x52)[0] for r in sorts]
    for r in rows(h):
        u = struct.unpack_from("<40H", r, 0)
        ways = [["drop%d" % i, u[20 + i], 0] for i in range(5)] + [["steal%d" % i, u[25 + i], 0] for i in range(3)] + [["poach%d" % i, u[34 + i], 0] for i in range(2)]
        ways += [["tome", u[37], u[36]] if u[36] != 0xFFFF else ["", 0xFFFF, 0], ["jar", u[39], u[38]] if u[38] != 0xFFFF else ["", 0xFFFF, 0]]
        out.append(dict(id="%04X" % u[4], ways=[[w, "%04X" % i] + (["%04X" % k, r[0x42 if w == "tome" else 0x43]] if k else []) for w, i, k in ways if i < 0x40 or 0x1000 <= i < 0x3000]))
        if u[0] < len(kinds) and kinds[u[0]] < 512:
            out[-1]["n"] = kinds[u[0]]
        if u[17] < len(plain) and u[18] < len(grow):
            out[-1].update(at=plain[u[17]], per=grow[u[18]])
        if u[0] < len(sorts):
            c = sorts[u[0]]
            if any(c[0x29:0x2E]):
                out[-1]["el"] = list(c[0x29:0x2E])
            if c[0x18] >> 4 & 1:
                out[-1]["air"] = 1
            moves = [x for x in struct.unpack_from("<8H", c, 0x30) if x < 0x2000]
            moves += [x for i in struct.unpack_from("<4H", r, 0x50) if i < len(minds) for x in minds[i]]
            if moves:
                out[-1]["moves"] = list(dict.fromkeys(moves))
        if u[11] > 0x1000 and u[11] < 0x2000:
            out[-1]["arm"] = "%04X" % u[11]
    return out


AIMS = ((0x1, "self"), (0x200000, "user"), (0x1000000, "cone"), (0x2000000, "line"))  # who or what an action goes out from, if it is not the target


def parse_actions(d, statuses, base=0):
    """battle_pack section 14 -> for every action what the game knows about it: mp, power, chance to hit, elements, status effects and their chance;
    far: how far away the target can be, in the same measure as the range of weapons (none: as far as the weapon reaches), size: how many times ten of it the area around has,
    aim: self, or what the area goes out from if not the target; wide: hits all in that area, off: takes the status effects away instead of causing them; way: how the game works out what happens, by: what it multiplies the power with"""
    out = []
    for r in st2e(d, base)[0]:
        o = dict(mp=r[10], way=r[8], pow=r[16], by=r[17], hit=r[18], el=bits(r[19], ELEMENTS), st=bits(struct.unpack_from("<I", r, 24)[0], statuses), chance=r[20], wide=int(r[6] > 0), far=r[5], size=r[6], aim=next((a for b, a in AIMS if struct.unpack_from("<I", r, 12)[0] & b), ""), off=int(r[8] in (1, 34)), kind=r[28])
        out.append({k: x for k, x in o.items() if x})
    return out


def parse_shades(d, base=0):
    """the same section -> the actions the game picks from for Shades of Black, each as likely as the next: every magick (30: kind 1) that stands among the black ones (44)"""
    return [i for i, r in enumerate(st2e(d, base)[0]) if r[30] == 1 and r[44] & 7 == 1]


def action_links(d):
    """the same section -> for every action: number of its name, the item or ability it belongs to, and its place in the menus of the game (None: in no menu).
    The names are not in the order of the actions: from Bio Mote to Float Mote each has the number of another one"""
    return [(*struct.unpack_from("<H", r, 52), *struct.unpack_from("<H", r, 34), r[56] * 17 + r[57] if r[56] < 255 else None) for r in st2e(d)[0]]


def parse_states(d, offset):
    """8 bytes inside an area script, two bits for each of the 32 status effects: 3 immune, 2 always there, 1 there at times -> [bits immune, bits always, bits at times]"""
    at, out = constants_base(d) + offset, [0, 0, 0]
    for i in range(32):
        n = d[at + i // 4] >> 2 * (i % 4) & 3
        if n:
            out[3 - n] |= 1 << i
    return out


SPAWN = re.compile(rb"[\x4f\x50](..)\x5d\x01\x30|\x4f(..)[\x4f\x50](..)\x5d\x31\x30", re.S)  # the script calls btlAtelSetUnit(n) and btlAtelSetLevel(level, range)


def parse_levels(d):
    """an area script -> [enemy (position in the list above), level, how many levels higher it can be] for every group, in order"""
    out = []
    for m in SPAWN.finditer(d):
        if m[1]:
            out.append([struct.unpack("<h", m[1])[0], 0, 0])
        elif out:
            out[-1][1:] = struct.unpack("<h", m[2])[0], struct.unpack("<h", m[3])[0]
    return out


def parse_chances(d, base=0):
    """battle_pack section 6 -> for each chain level (0-3) and each drop slot (common to very rare): [chance in percent, of 100 drops how many are 1, 2, 3 and 4 pieces]"""
    out = []
    for r in st2e(d, base)[0][:4]:
        out.append([[r[i], *r[6 + 4 * i:10 + 4 * i]] for i in range(4)])
    if len(out) != 4 or any(q[0] > 100 or sum(q[1:]) != 100 for l in out for q in l):
        raise ValueError("not the table of chances")
    return out


def parse_bazaar(d, base=0):
    """battle_pack section 57 -> what the bazaar makes: {gives, needs, gil, kind}; kind 2 needs no loot (monographs)"""
    out = []
    for r in st2e(d, base)[0]:
        u = struct.unpack_from("<17H", r, 0)
        pick = lambda at: [["%04X" % u[k], u[k + 1]] for k in at if u[k] != 0xFFFF and u[k + 1]]
        out.append(dict(gives=pick((2, 4, 6)), needs=pick((11, 13, 15)), gil=struct.unpack_from("<I", r, 16)[0], kind=r[20]))
    return out


def constants_base(d):
    """where an area script's table of constants starts (chests and spawn lists are offsets into it)"""
    return struct.unpack_from("<I", d, 0x40)[0]


def parse_chest(d, offset):
    """24 byte chest record inside an area script. flag 255 = the chest comes back; anything else = one time only.
    n: its number in the area, vary: the gil is rolled between 1 and the amount instead of being the amount"""
    at = constants_base(d) + offset
    r = d[at:at + 24]
    if len(r) < 24:
        return None
    x, z, marker, flag, chance, gil = struct.unpack_from("<hhBBBB", r, 4)
    a, b, c, e, g1, g2 = struct.unpack_from("<6H", r, 12)
    return dict(n=r[0], vary=marker >> 6 & 1, flag=flag, pos=[x / 10, z / 10], spawn=chance, gilChance=gil,
                items=["%04X" % k for k in (a, b)], rare=["%04X" % k for k in (c, e)], gil=[g1, g2])


PARTY = ["Vaan", "Ashe", "Fran", "Balthier", "Basch", "Penelo"]


def parse_start(d, base=0):
    """battle_pack section 16 -> {"Vaan": [ids], ...}: what each of them brings along when they join, magicks and gambits included"""
    recs, _ = st2e(d, base)
    return {name: list(dict.fromkeys("%04X" % x for x in struct.unpack_from("<10H", r, 88) if x != 0xFFFF)) for name, r in zip(PARTY, recs)}


MOTES = ["Reverse Mote", "Dark Mote", "Aero Mote", "Aquara Mote", "Bio Mote", "Shock Mote", "Holy Mote", "Scathe Mote", "Balance Mote", "Gravity Mote", "Cura Mote", "Dispel Mote", "Aeroga Mote", "Warp Mote", "Bubble Mote", "Hastega Mote",
         "Reflectga Mote", "Vanishga Mote", "Float Mote", "Eksir Berries", "Dark Matter", "Knot of Rust"]  # what these do stands in a row of its own


def help_lines(texts, items):
    """{id: what the game's menus say about it} for magicks, technicks, things to use up and gambits. texts: listhelp_action and listhelp_targetchip in one"""
    out = {}
    for c, i in items.items():
        n, k = int(c, 16), i.get("act")
        if i["name"] in MOTES:
            k = 229 + MOTES.index(i["name"])
        elif k is not None:
            k = k if k <= 80 else k - 22 if 158 <= k <= 181 else None
        elif n < 0x1000 and i["cat"] == "Item" and n < 0x1D:
            k = 88 + n + (n > 0x15)
        x = texts.get(160000 + (n & 0xFFF)) if i["cat"] == "Gambit" else texts.get(100000 + k) if k is not None else None
        if x and x.strip():
            out[c] = " ".join(x.split())
    return out


ACTIONS = range(9, 15)  # kinds of licences: 9 to 13 the schools of magick, 14 technicks


def parse_licenses(d, names, base=0):
    """battle_pack section 12 -> [{name, lp, kind, contents:[ids]}]. Gear has ids from 0x1000 on; magicks and technicks are numbers of actions, passives (kind 15) numbers of augments."""
    recs, _ = st2e(d, base)
    out = []
    for i, r in enumerate(recs):
        ids = [x for x in struct.unpack_from("<8H", r, 8) if x != 0xFFFF]
        out.append(dict(name=names[i] if i < len(names) else "", lp=r[4], kind=r[5], contents=ids))
    return out


JOBS = ["White Mage", "Uhlan", "Machinist", "Red Battlemage", "Knight", "Monk", "Time Battlemage", "Foebreaker", "Archer", "Black Mage", "Bushi", "Shikari"]


def parse_board(d):
    """one licence board (24 x 24, row by row) -> {licence number: its square}"""
    return {x: i for i, x in enumerate(struct.unpack_from("<576H", d, 8)) if x != 0xFFFF}


def parse_rewards(d, base=0):
    """battle_pack section 37 -> {"9000": {gil, items:[[id, count], ...]}}"""
    recs, _ = st2e(d, base)
    out = {}
    for i, r in enumerate(recs):
        gil, a, na, b, nb = struct.unpack_from("<IHHHH", r, 0)
        got = [[("%04X" % x), n] for x, n in ((a, na), (b, nb)) if n and x != 0xFFFF]
        if gil or got:
            out["%04X" % (0x9000 + i)] = dict(gil=gil, items=got)
    return out


# ---------------------------------------------------------------- what else a character can do besides magicks and technicks
def parse_acts(names, spelled, items):
    """{"X150": [name, kind, whose it is or which item]} for the actions that are no item of their own; names: those of all actions in their order;
    spelled: the names of the Quickenings on the license board; items: {id: name} of what can be used up"""
    out, left = {"X150": [names[150], "attack"]}, list(items.items())
    for n in range(82, 146):  # using an item is an action too
        i = next((x for x in left if x[1] == names[n]), None)
        if i:
            left.remove(i)
            out["X%d" % n] = [i[1], "item", i[0]]
    for n in range(182, 208):  # two for each esper
        out["X%d" % n] = [names[n], "esper", names[262 + (n - 182) // 2]]
    for n in range(208, 226):  # three for each character: Vaan, Fran, Balthier, Basch, Ashe, Penelo
        out["X%d" % n] = [spelled.get(n - 208, names[n]), "mist", (0, 2, 3, 4, 1, 5)[(n - 208) // 3]]
    for n in range(226, 242):  # what a long chain ends with
        if names[n] != "NOT USED":
            out["X%d" % n] = [names[n], "chain"]
    for n in range(262, 275):
        out["X%d" % n] = [names[n], "summon", "C0%02X" % (0x12 + n - 262)]
    return out
