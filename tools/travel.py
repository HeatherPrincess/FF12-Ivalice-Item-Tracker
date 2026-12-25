"""How to get from one area to the next: ways on foot, doors, lifts, trolleys, ferries, waystones, gate crystals, airships and the Strahl.

The roads come from the area scripts, what blocks them from the Randomizer's own rules (rules.py). What neither of them says is written
down here: obstacles inside one place, and the words for every obstacle. The result is what app/web/travel.js looks for ways in."""
import math, re, struct
import scripts, rules

# ---------------------------------------------------------------- what blocks the way between two places, in both directions. None as a second place: any
WALLS = {
    ("Giza Plains Rains", None): "It is only there during the Rains. With the Rainstone, the Weather Eye at Rabanastre's Southgate changes the weather",
    ("Giza Plains Dry", "Ozmone Plain"): "A fallen tree blocks the road. It only opens during the Rains, which the Rainstone brings",
    ("Giza Plains Rains", "Ozmone Plain"): "A tree blocks the road. It only opens during the Rains, which the Rainstone brings",
    ("Dalmasca Westersand", "Dalmasca Estersand North"): "A great sandstorm closes the way until the Earth Tyrant is beaten",
    ("Dalmasca Westersand", "Ogir-Yensa Sandsea"): "Soldiers close the way to the Sandsea until Judge Ghis is beaten on the Leviathan",
    ("Dalmasca Estersand", "Dalmasca Estersand North"): "The river Nebra is in the way. The ferry at South Bank Village only runs once Vossler is beaten and you have the Cactus Flower",
    ("Dalmasca Estersand", "Barheim Passage"): "The iron door to Barheim Passage is locked",
    ("Nalbina Fortress", "Mosphoran Highwaste"): "Soldiers close the gate to the Highwaste until Judge Bergan is beaten",
    ("Mosphoran Highwaste", "Mosphoran Highwaste Upper"): "Only a Chocobo gets up there. The wayward Chocobo in the Rays of Ashen Light wants Sylkis Greens",
    ("Salikawood", "Phon Coast"): "The great gate is broken. The Moogles of the Salikawood repair it once their boss gets Kupo Nuts",
    ("Golmore Jungle NW", "Golmore Jungle S"): "A magick barrier closes the path. Lente's Tear opens it",
    ("Golmore Jungle NW", "Golmore Jungle E"): "A magick barrier closes the path. Lente's Tear opens it",
    ("Ozmone Plain", "Henne Mines"): "Only a Chocobo gets through the thicket at the Shred",
    ("Henne Mines", "Henne Mines Deep"): "The gate at Ore Separation is firmly closed until you have enough Espers",
    ("Henne Mines Deep", "Henne Mines Feywood"): "This gate opens from the inside of the mines",
    ("Feywood", "Giruvegan"): "The gate at the Edge of Reason opens for Belias",
    ("Great Crystal", "Great Crystal Deep"): "The Waystone to the depths of the Great Crystal does not answer yet",
    ("Tchita Uplands", "Cerobi Steppe"): "A landslide blocks the path. Only a Chocobo gets over it",
    ("Sochen Cave Palace S", "Sochen Cave Palace Middle"): "The door is sealed. It needs the Soul Ward Key",
    ("Sochen Cave Palace N", "Sochen Cave Palace Middle"): "The door is sealed. It needs the Soul Ward Key",
    ("Archades", "Draklor Laboratory"): "The cab at Tsenoble only takes you there with the right chops",
    ("Bhujerba", "Dreadnought Leviathan"): "The guard at the North End of Travica Way only lets you on board under a condition",
    ("Draklor Laboratory", "Balfonheim"): "Doctor Cid waits behind the lift, which needs the Lab Access Card",
    ("Rabanastre", "Clan Hall"): "The doorman of the Clan Hall lets nobody in without the Clan Primer",
    ("Lowtown", "Royal Palace"): "The old door to the Waterway only opens for the Crescent Stone",
    ("Zertinan Caverns Center", None): "A sinkhole is in the way. Its sand only moves during the Rains in the Giza Plains, which the Rainstone brings",
    ("Zertinan Caverns Connector N", "Zertinan Caverns NW"): "A sinkhole is in the way. Its sand only moves during the Rains in the Giza Plains, which the Rainstone brings",
    ("Pharos of Ridorana", "Pharos of Ridorana Subterra"): "The way down only opens with Black Orbs at the altar of the Wellspring",
}

# ---------------------------------------------------------------- obstacles between two areas of the same place: what it takes, in words. "<" at the front: only on the way there
INNER = {
    ("lus_b02", "lus_b03"): ("<I(807E)", "The gate needs the Site 3 Key"),
    ("lus_d01", "lus_d03"): ("<I(807F)", "The gate needs the Site 11 Key"),
    ("rui_b01", "rui_e01"): ("<I(80B5)", "The door needs the Ageworn Key"),
    ("mrm_b01", "mrm_d04"): ("I(8078)", "The Waystone needs the Dawn Shard"),
    ("mrm_b01", "mrm_g01"): ("<I(8085)", "The Waystone only answers to the Stone of the Condemner"),
    ("bds_a02", "bds_f01"): ("<AND(I(8081)|I(8084))", "The door needs the Medallion of Bravery and the Lusterless Medallion"),
    ("bds_c01", "bds_g01"): ("<AND(I(8083)|I(8084))", "The door needs the Medallion of Love and the Lusterless Medallion"),
    ("bds_b01", "bds_e01"): ("<I(8082)", "The door needs the Medallion of Might"),
    ("alc_f01", "alc_c01"): ("<OR(I(2113|3)|I(2112))", "The cab driver wants to see three Pinewood Chops, or the Sandalwood Chop"),
    ("alc_a01", "alc_c01"): ("<OR(I(2113|3)|I(2112))", "The lift is for people with three Pinewood Chops, or the Sandalwood Chop"),
    ("rsn_d01", "rsn_y01"): ("<I(8076)", "The cell needs the No. 1 Brig Key"),
    ("rsn_b03", "rsn_b04"): ("", ""),
    ("dor_c12", "dor_b01"): ("<I(809E)", "The door needs the Lab Access Card"),
    ("hne_a01", "hne_b01"): ("I(Defeat Tiamat)", "This shortcut opens once Tiamat is beaten"),
    ("grm_f01", "grm_e13"): ("", ""),
    ("rbl_a01", "rbl_b01"): ("<I(2116|3)", "The altar at the Wellspring wants three Black Orbs"),
    ("rbl_b01", "rbl_d01"): ("<I(2116|3)", "The way up opens once Pandaemonium is beaten"),
    ("rbl_f02", "rbl_a03"): ("", ""),
}

# ---------------------------------------------------------------- ways that are no plain exit or door: from, to, how (in words), what kind
CARD = [("dor_c01", "dor_c03"), ("dor_c12", "dor_c15"), ("dor_d01", "dor_d02"), ("dor_d01", "dor_d07"), ("dor_e01", "dor_e08"), ("dor_e01", "dor_e10"), ("dor_e01", "dor_e13"), ("dor_e01", "dor_e15")]  # the locked rooms of Draklor
LINKS = [
    *((b, a, "", "door") for a, b in CARD),
    ("slm_a01", "grm_g01", "Take the right Door on the map. The left one is shut and needs the Crescent Stone", "door"),
    ("dst_b01", "dst_b02", "Take the ferry at the pier", "boat"), ("dst_b02", "dst_b01", "Take the ferry at the pier", "boat"),
    ("gol_a02", "vic_a03", "Examine the end of the dead-end path in the North-East: the hidden way to Eruyt opens", "hidden"),
    ("gol_a03", "vic_a03", "Examine the end of the dead-end path in the North: the hidden way to Eruyt opens", "hidden"),
    ("ozm_c01", "hne_a01", "Ride the Chocobo through the thicket", "ride"), ("hne_a01", "ozm_c01", "Ride a Chocobo through the thicket", "ride"),
    ("mnt_b02", "mnt_b03", "Ride the wayward Chocobo up the slope", "ride"), ("pla_a05", "srb_a01", "Ride a Chocobo over the landslide", "ride"), ("srb_a01", "pla_a05", "Ride a Chocobo over the landslide", "ride"),
    ("frs_d01", "fon_a06", "Go through the great gate", "walk"),
    ("byu_a01", "rsn_a01", "Talk to the guard at the North End", "talk"), ("rsn_a01", "byu_a01", "Leave with the airship", "talk"), ("rsn_b01", "byu_a01", "Leave with the airship", "talk"), ("rsn_z02", "rsn_a01", "", "talk"),
    ("rsn_d01", "rsn_y01", "Open the cell", "door"), ("rsn_y01", "rsn_d01", "", "door"),
    ("alc_f01", "alc_c01", "Take the cab", "ride"), ("alc_c01", "alc_f01", "Take the cab", "ride"), ("alc_a01", "alc_c01", "Take the lift", "lift"), ("alc_c01", "alc_a01", "Take the lift", "lift"),
    ("alc_c01", "dor_a01", "Take the cab to the Draklor Laboratory", "ride"), ("alc_c01", "dor_d01", "Take the cab to the Draklor Laboratory", "ride"), ("dor_d01", "alc_c01", "", "door"),
    *[(a, b, "Take the lift", "lift") for a in ("dor_a01", "dor_c01", "dor_d01", "dor_e01", "dor_a12", "dor_a23", "dor_c12") for b in ("dor_c01", "dor_d01", "dor_e01", "dor_c12") if a != b],
    ("rui_a05", "rui_b03", "Take the lift", "lift"), ("rui_b03", "rui_a05", "Take the lift", "lift"),
    ("rui_b03", "rui_b02", "", "door"), ("rui_b02", "rui_b03", "", "door"),
    ("rwg_b01", "rwg_a01", "Touch the Waystone", "warp"), ("rwg_a01", "rwg_b01", "", "door"), ("rwg_e01", "rwg_b01", "Touch the Waystone", "warp"),
    ("mrm_b01", "mrm_d04", "Touch the Waystone", "warp"), ("mrm_d04", "mrm_b01", "Touch the Waystone", "warp"), ("mrm_b01", "mrm_g01", "Touch the Waystone", "warp"), ("mrm_g01", "mrm_b01", "Touch the Waystone", "warp"),
    ("mfr_c03", "gil_a01", "Call Belias at the gate", "door"), ("gil_a01", "mfr_c03", "Go back through the gate", "door"),
    ("gil_a01", "gil_a02", "Touch the Waystone", "warp"), ("gil_a02", "gil_a01", "Touch the Waystone", "warp"), ("gil_a02", "gil_b01", "Touch the Waystone", "warp"), ("gil_b01", "gil_a02", "Touch the Waystone", "warp"),
    ("gil_c02", "gil_e01", "Touch the Waystone", "warp"), ("gil_e01", "gil_c02", "Touch the Waystone", "warp"), ("gil_e01", "gil_a02", "Touch the Waystone", "warp"), ("gil_g10", "gil_d01", "Touch the Waystone", "warp"), ("gil_d01", "gil_g10", "Touch the Waystone", "warp"),
    ("gil_d01", "gil_a02", "Touch the Waystone", "warp"),
    ("rbl_c02", "rbl_d01", "", "door"), ("rbl_d01", "rbl_c02", "", "door"), ("rbl_b01", "rbl_d01", "Go through the arena of Pandaemonium", "door"), ("rbl_f02", "rbl_a03", "Go through the arena of Slyt", "door"), ("rbl_m01", "rbl_n01", "Go through the arena of Fenrir", "door"), ("rbl_n01", "rbl_a05", "", "lift"),
    ("rbl_a05", "rbl_n01", "", "door"), ("rbl_a01", "rbl_g01", "Take the lift down to the Subterra", "lift"), ("rbl_g01", "rbl_h01", "Take the lift", "lift"), ("rbl_h01", "rbl_i01", "Take the lift", "lift"),
    ("rbl_i01", "rbl_h01", "Take the lift", "lift"), ("rbl_h01", "rbl_g01", "Take the lift", "lift"), ("rbl_g01", "rbl_a01", "Take the lift", "lift"), ("rbl_i01", "dgl_n01", "", "door"), ("dgl_n01", "rbl_a01", "", "warp"),
    ("dgl_h01", "rbl_q01", "", "door"), ("rbl_q01", "dgl_g01", "Touch the Waystone", "warp"), ("dgl_g01", "var_a04", "The end of the Pharos brings you to Balfonheim", "story"), ("dor_b01", "var_a04", "After Doctor Cid you are brought to Balfonheim", "story"),
    ("slm_a01", "rrp_a01", "Go through the old door to the Waterway and on to the palace cellars", "story"), ("rrp_a04", "rrp_a05", "", "door"), ("rrp_a06", "nal_a01", "The escape through the Waterway ends in the Nalbina Dungeons", "story"),
    ("nal_b01", "nal_c02", "After the fight in the arena", "story"), ("nal_c01", "nal_d01", "", "door"), ("nal_d01", "mic_a01", "", "door"), ("mic_c01", "dst_a05", "Leave Barheim Passage", "door"),
    ("hne_b01", "vic_a01", "After Tiamat you are brought to Eruyt", "story"),
    ("grm_e03", "mic_d01", "Go through the great door, once it was opened from the other side", "door"),
    ("ztc_d01", "ztc_c01", "", "walk"),
    *[(p, "bhm_a01", "Choose the Bahamut at the counter for Private Airships", "strahl") for p in ("rbn_b01", "nac_b01", "byu_b01", "alc_e01", "var_b01")],
    ("bhm_b01", "bhm_c01", "Take the lift", "lift"), ("bhm_c01", "bhm_d01", "", "story"),
]
# lines from region to region that no map of the game shows: from, to, only in this direction, gets its lane last: the long one through the middle of the map, so that the others stay short
MORE = [("rbn_a18", "sav_d01", False, False), ("slm_a01", "rrp_a01", True, False), ("rrp_a06", "nal_a01", True, True), ("nal_c01", "mic_a01", True, False), ("byu_a01", "rsn_a01", False, False), ("alc_c01", "dor_a01", False, False)]
STALE = {("Garamsythe Waterway", "Royal Palace of Rabanastre")}  # and one that they show, but that only scenes of the story lead through
# regions that no line leads to: how one gets there, in a few words for the map
FLY = {"Bhujerba": "Take the Skyferry or the Strahl", "Ridorana Cataract": "Take the Strahl", "Bahamut": "Take the Strahl", "Nalbina Fortress (Siege)": "Only in the Prologue"}
NOT = {("rbn_a10", "slm_a02"), ("slm_a02", "rbn_a10"), ("slm_a03", "grm_a02"), ("nac_a03", "nal_a01"), ("vic_a01", "vic_a03"), ("vic_a03", "gol_a03"), ("slm_a01", "grm_a01"), ("grm_a01", "slm_a01"), ("slm_a01", "grm_a04"), ("nal_c01", "nal_c02"), ("nal_d01", "nal_c01"),
       ("dgl_n01", "rbl_a01"), ("bul_a03", "bul_a02"), ("rrp_a06", "grm_a04"), ("rwf_c01", "rbl_c01"), ("ztc_c03", "ztc_c04"), ("dst_b01", "dst_c01"), ("dst_a04", "dst_b02"), ("dst_c01", "dst_b01"), ("dst_b02", "dst_a04")}
# what a way asks for that no other list says
# (V: having been in an area. N: a boss that must not be beaten yet, by its number)
ASKS = {("fon_a06", "frs_d01"): ("AND(I(80EF)|V(frs_d01))", "The great gate is broken. The Moogles who repair it are on the other side, in the Salikawood"), ("slm_a01", "rrp_a01"): ("AND(I(8080)|N(A04))", "The old door to the Waterway only opens for the Crescent Stone, and only until the Mimic Queen is beaten"), ("grm_e03", "mic_d01"): ("V(mic_d01)", "The great door only opens from the side of Barheim Passage"), ("hne_c02", "hne_e01"): ("V(hne_e01)", "This shortcut only opens from the other side"),
        ("rbl_g01", "rbl_h01"): ("I(2116|15)", "The altar of the Penumbra wants five more Black Orbs"), ("rbl_a01", "rbl_g01"): ("I(2116|3)", "The way down opens with the Black Orbs of the Wellspring"),
        ("rbl_h01", "rbl_i01"): ("I(2116|15)", "The altar of the Umbra wants seven more Black Orbs"), ("gol_a03", "vic_a03"): ("", ""), ("hne_b01", "vic_a01"): ("", ""),
        ("byu_a01", "rsn_a01"): ("OR(I(Basch)|I(80AC))", "The guard at the North End of Travica Way only lets you on board with Basch in the party or with the Goddess's Magicite"),
        **{(p, "bhm_a01"): ("AND(I(8070)|I(2118))", "The Strahl only flies to the Bahamut with the Writ of Transit and a Systems Access Key") for p in ("rbn_b01", "nac_b01", "byu_b01", "alc_e01", "var_b01")},
        **{(p, q): ("I(809E)", "The door needs the Lab Access Card") for p, q in CARD},
        ("rwf_c01", "rbl_a01"): ("", ""), ("dgl_g01", "var_a04"): ("", ""), ("dor_b01", "var_a04"): ("", ""), ("rrp_a06", "nal_a01"): ("", ""), ("nal_c01", "nal_d01"): ("", ""), ("nal_d01", "mic_a01"): ("", ""), ("mic_c01", "dst_a05"): ("", "")}

# ---------------------------------------------------------------- areas an obstacle cuts in two: the second half, and which neighbours lie there (with the exits' positions where one neighbour touches both halves)
HALVES = {
    "enw_a02": ("Nam-Yensa Sandsea Belito", ["ztc_c04"]),
    "gol_a01": ("Golmore Jungle S", [("gol_a02", 110, 252)]),
    "gol_a02": ("Golmore Jungle S", [("gol_a01", 122, 252), "gol_b01"]),
    "ztc_a02": ("Zertinan Caverns N", [("ztc_c01", 267, 85)]),
    "ztc_b02": ("Zertinan Caverns S", ["ozm_a02"]),
    "ztc_c01": ("Zertinan Caverns N", ["ene_a03", ("ztc_a02", 252, 79)]),
    "ztc_c03": ("Zertinan Caverns NW", ["enw_a04", "ztc_c04"]),
    "hne_c04": ("Henne Mines Feywood", ["mfr_a03"]),
    "mnt_d01": ("Mosphoran Highwaste Upper", ["mnt_b03"]),
}
FIRST = {"enw_a02": "Nam-Yensa Sandsea", "gol_a01": "Golmore Jungle NW", "gol_a02": "Golmore Jungle NW", "hne_c04": "Henne Mines Deep", "mnt_d01": "Mosphoran Highwaste"}
# where an obstacle really stands, if that is not simply the exit on either side of it: between which two (halves of) areas, then the area it stands in and the spot.
# From the game's own map signs (jungle barriers, fallen tree) and the pieces of the caverns' scenery that change with the Rainstone (sinkholes)
BARS = {
    ("gol_a01", "gol_a01*"): ("gol_a01", 81.7, 189.4),
    ("gol_a02", "gol_a02*"): ("gol_a02", 175.7, 209.5),
    ("gol_a02", "gol_a03"): ("gol_a02", 285.0, 186.5),
    ("sav_c01", "ozm_a01"): ("sav_c01", 106.0, 77.0),
    ("ztc_a01", "ztc_a02"): ("ztc_a01", 357.8, 102.7),
    ("ztc_b02", "ztc_b02*"): ("ztc_b02", 280.0, 402.0),
    ("ztc_c01", "ztc_c01*"): ("ztc_c01", 199.4, 70.4),
    ("ztc_c03", "ztc_c03*"): ("ztc_c03", 94.0, 130.0),
    ("hne_b01", "hne_c01"): ("hne_b01", None, None),
}
APART = {"mnt_d01", "enw_a02", "ztc_a02"}  # halves with no way from one to the other inside the area itself
PORTS = {"rbn_b01": "80E1", "nac_b01": "80E2", "byu_b01": "80E3", "alc_e01": "80E4", "var_b01": "80E5"}  # aerodrome -> the Aeropass it needs
FLIGHTS = [("rbn_b01", "nac_b01"), ("rbn_b01", "byu_b01"), ("rbn_b01", "alc_e01"), ("nac_b01", "alc_e01"), ("nac_b01", "var_b01"), ("byu_b01", "var_b01"), ("alc_e01", "var_b01")]
ANCHORS = {"dst_a05": 1, "wdl_a06": 1, "sav_c02": 1, "sav_f02": 1, "ene_a08": 1, "enw_a05": 1, "ozm_b04": 1, "rbn_b01": 1, "byu_b01": 1, "nac_b01": 1, "pbc_c01": 2, "mnt_d01": 2, "fon_a06": 3, "pla_a06": 3, "rwf_a01": 3, "srb_a04": 4, "alc_e01": 4, "var_b01": 4}
STORY = re.compile(r"_[wxyz]\d\d$|^(naf|asp|tri)_")
GOES = re.compile(r"talk|touchon|dor0|map_ele|map_jump|map_return|\u306f\u3044|\u958b\u304f|\u30a8\u30ec|\u30bf\u30af\u30b7\u30fc|\u8ee2\u9001")
DOOR = {"\u30c8\u30ed\u30c3\u30b3": ("ride", "Take the trolley"), "\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8": ("door", "Take the shortcut"), "\u30ef\u30fc\u30d7": ("warp", "Touch the Waystone"), "warp": ("warp", "Touch the Waystone"), "ele": ("lift", "Take the lift")}


OPEN = [("Salikawood", "Necrohol of Nabudis"), ("Salikawood", "Nabreus Deadlands"), ("Necrohol of Nabudis", "Nabreus Deadlands"), ("Golmore Jungle S", "Golmore Jungle E")]  # next to each other with nothing in between; the rules know longer ways round
EVENTS = {("Garamsythe Waterway", "Royal Palace"), ("Nam-Yensa Sandsea Belito", "Nam-Yensa Sandsea"), ("Lowtown", "Barheim Passage"), ("Lowtown", "Nalbina Dungeon")}  # doors of the story, or no way back


def icons(v, n, ids):
    """the signs on the game's own maps: {area: [(group, sign, x, z)]}, in the map picture's coordinates"""
    out = {}
    for k in range(n):
        d = v.read("ps2data/image/ff12/myoshiok/us/worldmap/menumap_sub%02d.bin" % k)
        c = struct.unpack_from("<I", d, 0x10)[0]
        for o in struct.unpack_from("<%dH" % c, d, 0x14):
            m, _, q0 = struct.unpack_from("<3H", d, 0x10 + o)
            if q0 == 0xFFFF or m not in ids:
                continue
            p = 0x10 + o + q0
            assert d[p:p + 8] == b"NAVIICN2", "the signs of the maps moved"
            for g in range(10):
                o2, c2 = struct.unpack_from("<HH", d, p + 10 + 4 * g)
                for q in range(c2):
                    x, z = struct.unpack_from("<2h", d, p + o2 + 16 * q)
                    out.setdefault(ids[m], []).append((g, d[p + o2 + 16 * q + 8], x, z))
    return out


def strip(need, place):
    """a rule without 'being at that place'"""
    n = rules.parse(need) if need else None

    def cut(n):
        if isinstance(n, str) or n is None:
            return n
        f, a = n
        if f == "I" and a[0] == place:
            return None
        if f in ("AND", "OR"):
            parts = [x for x in map(cut, a) if x is not None]
            return None if not parts else parts[0] if len(parts) == 1 else (f, parts)
        return n
    return rules.text(cut(n))


def build(areas, script, ids, logic, free, marks, arrive, names, warn):
    """areas: the app's areas; script(a): its text; logic: the Randomizer's ways between places; free: places without a rule; arrive: {area: {entry: position}}; names: what the game calls an item, which is also how the menu of a crystal calls a place"""
    mids = {e["mid"]: a for a, e in areas.items()}
    ways = {}  # (place, place) -> what it takes
    for l in logic:
        if l.get("traits") == "Way" and not re.search(r"Strahl|Skyferry|Airship|Bahamut", l["name"]):
            for g in l["gives"]:
                ways[l["area"], g] = strip(l["req"], l["area"])

    def rule(p, q):
        """what it takes from one place to the next; None: there is no such way"""
        if p == q:
            return ""
        if (p, q) in ways:
            return ways[p, q]
        if (q, p) in ways:
            return ways[q, p]
        return "" if p in free and q in free or (p, q) in OPEN or (q, p) in OPEN or (p, q) == ("Barheim Passage", "Garamsythe Waterway") else None

    def wall(p, q):
        return next((t for (x, y), t in WALLS.items() if {p, q} == {x, y} or y is None and x in (p, q)), "")

    def half(a, b=None, at=None):
        """which half of an area an exit lies in"""
        if a not in HALVES:
            return a
        for h in HALVES[a][1]:
            if h == b or isinstance(h, tuple) and h[0] == b and at and abs(h[1] - at[0]) + abs(h[2] - at[1]) < 12:
                return a + "*"
        return a

    def of(node):
        a = node.rstrip("*")
        if a in HALVES:
            return HALVES[a][0] if node != a else FIRST.get(a, "Zertinan Caverns Center")
        return areas[a]["place"][0] if areas[a].get("place") else None

    text, seen, out = {}, {}, []
    found = {}  # (area, area) -> [(position, kind, words)]
    entries, spare = {}, {}  # where one arrives in b when coming from a; and in a scene of the story
    for a, e in areas.items():
        if STORY.search(a):
            continue
        text[a] = script(a) or ""
        for x in e["exits"]:
            for b in x["to"]:
                if b in areas and not STORY.search(b) and b != a:
                    found.setdefault((a, b), []).append((x.get("pos"), "walk", ""))
        if e.get("way") and (a, e["way"]) not in found:
            found[a, e["way"]] = [(None, "warp", "Touch the Waystone")]
        for name, _, body in scripts.actors(text[a]):
            if "mapjump(" not in body:
                continue
            for t, f, _ in scripts.lines(body, e["mid"]):
                for m in re.finditer(r"mapjump\((0x[0-9a-f]+|\d+), (\d+), \d+\)", t):
                    b = mids.get(int(m[1], 0))
                    if not b or b == a or STORY.search(b) or name.startswith("telepo"):
                        continue
                    p, l = arrive[b].get(int(m[2])), areas[b].get("layers")
                    if p and (not l or any(q["x0"] - 9 < p[0] < q["x0"] + q["w"] + 9 and q["z0"] - 9 < p[1] < q["z0"] + q["h"] + 9 for q in l)):
                        if GOES.search(f) or name.startswith("__MJ_CTRL"):
                            entries.setdefault((a, b), p)
                        else:
                            spare.setdefault((a, b), p)
                    if GOES.search(f) and not name.startswith("__MJ_CTRL") and (a, b) not in NOT and not any(w[1] == "walk" for w in found.get((a, b), [])):
                        kind, words = next((k for q, k in DOOR.items() if q in name), ("door", ""))
                        if (kind, words) not in [w[1:] for w in found.setdefault((a, b), [])]:
                            found[a, b].append((None, kind, words))
    for a, b, words, kind in LINKS:
        if a in areas and b in areas:
            old = found.pop((a, b), [])
            found[a, b] = [(next((w[0] for w in old if w[0]), None), kind, words)]
    entries = {**spare, **entries}
    for (a, b), l in sorted(found.items()):
        if (a, b) in NOT and not any(a == x[0] and b == x[1] for x in LINKS):
            continue
        for at, kind, words in l:
            at = at or STANDS.get((a, b)) or entries.get((b, a))
            f, t = half(a, b, at), half(b, a, entries.get((a, b)))
            if a in HALVES or b in HALVES:  # the two sides of one exit belong together
                back = [w[0] for w in found.get((b, a), []) if w[0]]
                e = entries.get((a, b))
                if e and back and b in HALVES:
                    t = half(b, a, min(back, key=lambda p: abs(p[0] - e[0]) + abs(p[1] - e[1])))
                if a in HALVES and b in HALVES and at:  # the nth exit of one side leads to the nth of the other
                    here = [w[0] for w in l if w[0]]
                    if len(here) == len(back) > 1:
                        pair = {tuple(p): back[i] for i, p in enumerate(here)}
                        t = half(b, a, PAIR.get((a, b, round(at[0])), pair[tuple(at)]))
            need, why = "", ""
            p, q = of(f), of(t)
            if (a, b) in ASKS:
                need, why = ASKS[a, b]
            elif (a, b) in INNER or (b, a) in INNER:
                need, why = INNER.get((a, b)) or INNER[b, a]
                if need.startswith("<"):
                    need = need[1:] if (a, b) in INNER else ""
            elif p != q:
                need = rule(p, q)
                if need is None:
                    if (p, q) not in EVENTS and (q, p) not in EVENTS:
                        warn.append("no way between %s and %s: %s %s" % (p, q, a, b))
                    continue
                why = wall(p, q) if need else ""
                if need and not why:
                    warn.append("no words for what blocks %s - %s (%s %s): %s" % (p, q, a, b, need))
            if words == "Take the trolley":
                need, why = "V(%s)" % b, "The trolley only goes to stations you have been to"
            if (f, t, kind, words, need) in seen and not (at and kind == "walk"):
                continue
            seen[f, t, kind, words, need] = 1
            row = [f, t, kind, *([round(at[0], 1), round(at[1], 1)] if at else [None, None]), words, need, why if need else ""]
            while row[-1] in ("", None):
                row.pop()
            out.append(row)
    for a, (place, _) in HALVES.items():
        for f, t in ((a, a + "*"), (a + "*", a)):
            need = rule(of(f), of(t))
            if a in APART or need is None or a == "hne_c04" and f != a:
                continue
            out.append([f, t, "inside", None, None, "", need, wall(of(f), of(t))])

    # -------------------------------------------------------- some areas exist twice, one of them only while the story passes through
    near = {}
    for r in out:
        near.setdefault(r[0].rstrip("*"), set()).add(r[1].rstrip("*"))
    reached, todo = {"rbn_a18", *ANCHORS}, ["rbn_a18", *ANCHORS]
    while todo:
        for b in near.get(todo.pop(), ()):
            if b not in reached:
                reached.add(b)
                todo.append(b)
    plain = lambda a: areas[a]["name"].split(" (")[0]
    same = {a: b for a in areas if a not in reached and not STORY.search(a) for b in [next((b for b in sorted(reached) if b[:3] == a[:3] and plain(b) == plain(a)), None)] if b}
    lost = [a for a in areas if a not in reached and a not in same and not STORY.search(a)]
    if lost:
        warn.append("nobody finds the way to %s" % lost)

    # -------------------------------------------------------- one exit of the map data can stand for several real ones: then the place where one arrives from over there is closer
    twin = lambda n: same.get(n.rstrip("*"), n.rstrip("*"))
    for r in out:
        if len(r) < 5 or r[3] is None or sum(q[:2] == r[:2] for q in out) > 1:
            continue
        if len({twin(q[1]) for q in out if q[0] == r[0] and q[3:5] == r[3:5]}) < 2:
            continue
        e = entries.get((r[1].rstrip("*"), r[0].rstrip("*")))
        if e and math.hypot(e[0] - r[3], e[1] - r[4]) > 25:
            r[3:5] = [round(e[0], 1), round(e[1], 1)]

    # -------------------------------------------------------- the sign of an obstacle: one, on the spot where it stands. 0: none, because it is no obstacle but a road of the other season
    bars = {}
    for r in out:
        if len(r) > 6 and r[6]:
            pair = BARS.get((r[0], r[1])) or BARS.get((r[1], r[0]))
            if r[7:] and r[7] == WALLS["Giza Plains Rains", None]:
                bars["%s>%s" % (r[0], r[1])] = 0
            elif pair:
                x, z = pair[1:] if pair[1] is not None else next((q[3], q[4]) for q in out if q[0] == pair[0] and q[1] in (r[0], r[1]) and q[3] is not None)
                bars["%s>%s" % (r[0], r[1])] = [pair[0], x, z]
    lost = [k for k in BARS if "%s>%s" % k not in bars and "%s>%s" % k[::-1] not in bars]
    if lost:
        warn.append("obstacles without a way: %s" % lost)

    # -------------------------------------------------------- crystals, anchors
    gates = {}
    for name, _, body in scripts.actors(script("rbl_a01")):
        if name.startswith("telepo"):
            for t, _, c in scripts.lines(body, 0):
                m = re.match(r"mapjump\((0x[0-9a-f]+|\d+), (\d+)", t)
                k = m and re.search(r"\['(\d+)'\]|default", c[-1])
                if m and int(m[1], 0) in mids:
                    n = re.findall(r"'(\d+)'", c[-1])
                    gates[mids[int(m[1], 0)]] = ("%04X" % int(n[0]) if n else "805C", arrive[mids[int(m[1], 0)]].get(int(m[2])))
    crystals, strahl = {}, {}
    for a, e in areas.items():
        if a in ANCHORS:
            strahl[a] = [ANCHORS[a]]
        if STORY.search(a) or not e.get("layers"):
            continue
        l, s = e["layers"][0], marks.get(a, [])
        spot = lambda g, k: [[round(l["x0"] + x, 1), round(l["z0"] + z, 1)] for q, n, x, z in s if q == g and n in k]
        c = spot(3, (1, 2)) or spot(5, (1, 2))
        near = arrive[a].get(None)
        if a in gates:
            crystals[a] = [*(c[0] if c else gates[a][1] or [None, None]), gates[a][0]]
        elif spot(3, (1,)) or "system_crystal_actor" in text.get(a, ""):
            p = c[0] if c else next(iter(scripts.spots(text[a], e["mid"], "system_crystal")), None)
            if p:
                crystals[a] = list(p)
            else:
                warn.append("save crystal without a position: " + a)
        if a in ANCHORS:
            strahl[a] += (spot(8, (15,)) or [[]])[0]
    parts = {a: [[*c["pos"], int("I(%s)" % of(a) != (areas[a].get("chestReq") or {}).get(c["off"], ""))] for c in areas[a]["chests"]]
             + [[r[3], r[4], int(r[0][-1] == "*")] for r in out if r[0].rstrip("*") == a and len(r) > 4 and r[3] is not None] for a, (place, _) in HALVES.items()}
    return dict(ways=out, bars=bars, halves=parts, gates={a: g[0] for a, g in gates.items()}, menu={a: names(g[0]) for a, g in gates.items()}, crystals={a: c[:2] for a, c in crystals.items()}, anchors=strahl, same=same, ports=PORTS, flights=FLIGHTS)


PAIR = {}
STANDS = {("dst_b01", "dst_b02"): (156.8, 249.7), ("alc_c01", "dor_a01"): (139.1, 93.8), ("slm_a01", "rrp_a01"): (92.0, 51.8)}  # the boat at the pier, the cab driver, the old door
