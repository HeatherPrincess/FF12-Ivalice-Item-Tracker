"""What the area scripts and cutscenes hand out themselves: neither a quest of the app's list, nor a treasure, a merchant or an enemy.
The scripts say what and where; this file only adds how, in a few words. Anything new without words here stops the build."""
import re, collections

GIVES = re.compile(r"(?:\b(?:additemmes|additem_47f|additem)\(|g_com_set_get_label(?:_\d)? = )(0x[0-9a-fA-F]+)")
SOLD = re.compile(r"local_var_\w+\[\d+\] = 0x(80[0-2][0-9a-f]);")  # the maps the Cartographers' Guild sells

# rewards (9...) and items -> how one gets them. A second entry: the areas, where the script does not name the item or a cutscene does it
HOW = {
    "9053": "Win the prisoners' guessing game",
    "9054": "Kytes opens a door for you",
    "9055": "Strike the Wyrm Snout after Hunt 42 (Behemoth King)",
    "905B": "Speak to Ktjn about her future",
    "905C": "Speak to Ktjn about her future",
    "906B": "Speak to July, the streetear from Nalbina",
    "906D": "Scrap of Paper on the ground",
    "9071": "Mysterious Glint on the ground",
    "9080": "Sell 99 Empty Bottles from fishing",
    "9082": "The treasure hunter you brought medicine to",
    "9083": "The treasure hunter you brought medicine to",
    "9084": "The treasure hunter you brought medicine to",
    "9085": "Hold the blue bottle to the glow",
    "9086": "Hold the green bottle to the glow",
    "9087": "Hold the red bottle to the glow",
    "9088": "The yellow bottle and the windmills",
    "9089": "Hold the black bottle to the glow",
    "908C": "Bring back Pilika's Diary and say that you read it",
    "9120": "Buried in the ground; a note in the mines tells where",
    "9121": "Speak to Larsa's guard",
    "2109": "Mysterious Glint on the ground",
    "210A": "Mysterious Glint on the ground",
    "210B": "Small Phial on the ground",
    "210C": "Aekom, after the hunt for Nidhogg",
    "210D": "Bottle of Spirits on the ground",
    "2114": "The bangaa at the closed gate",
    "2115": "Sparkling Light on the ground",
    "2117": "High-chief Zayalu",
    "8072": ("After the fight with the Rogue Tomato", ["dst_a01"]),
    "8075": "Old Dalan",
    "8079": "Masyua",
    "807A": "Fill the Shadestone at the dark crystals",
    "8080": ("Old Dalan", ["slm_a03"]),
    "8094": "Fishing Rod by the water",
    "8095": "Gilgamesh leaves it behind",
    "8096": ("The cactoids, while you fish", ["dst_b01"]),
    "8097": ("The cactoids, while you fish", ["dst_b01"]),
    "80A4": "Message in the blue bottle",
    "80A5": "Message in the green bottle",
    "80A6": "Message in the red bottle",
    "80A7": "Message in the yellow bottle",
    "80A8": "Message in the black bottle",
    "8022": ("Found in the story", ["dor_d01"]),
    "802C": ("Found in the story", ["nal_c02"]),
    "1183": ("Given by the story, for a while", ["rwg_e01"]),
    "1182": "Given by the story, for a while",
    "117E": ("Given by the story, for a while", ["rsn_b01"]),
    "10A2": ("Given by the story", ["gil_z01"]),
    "10A3": "Given by the story",
    **{"%04X" % x: ("Go fishing with Ruksel", ["dst_b01"]) for x in (*range(0x9072, 0x907D), *range(0x2100, 0x2104))},
    **{"%04X" % x: "Win foot races" for x in range(0x90CB, 0x90F3)},
}
OLD = {"8072", "8075", "8079", "8080", "8022", "802C", "1183", "1182", "117E", "10A2", "10A3"}  # Open World has no story and other rewards in these places


def given(texts):
    """{area: script} -> {id: [areas]}"""
    out = collections.defaultdict(list)
    for a, s in sorted(texts.items()):
        for x in sorted({int(m, 16) for m in GIVES.findall(s)}):
            out["%04X" % x].append(a)
    return out


def build(old, new, areas, checks, prizes, items, trophies):
    """old, new: {area: script} of the game and of the Randomizer. Returns the list for the app and {check: item} for rewards that hand out something else in the original game."""
    was = {}
    olden, now = given(old), given({**old, **new})
    for i, (c, _) in enumerate(trophies):
        was[c] = "%04X" % (0x80B8 + i)
    was["90AF"], was["90B0"], was["90C9"] = "807B", "80AD", "801D"
    for c in checks:  # the maps and candles in urns
        m = re.match(r"(Map|Candle) of (.*) Urn$", c["name"])
        if m:
            here = [k for k, l in olden.items() if k in items and items[k]["cat"] == "Map" and set(l) & {w["area"] for w in c["where"]} and ("Candle" in items[k]["name"]) == (m[1] == "Candle")]
            if len(here) > 1:
                here = [k for k in here if m[2] in items[k]["name"]]
            if len(here) != 1:
                raise SystemExit("which map is in %s? %s" % (c["name"], here))
            was[c["id"]] = here[0]
    out, known = [], {c["id"] for c in checks}
    have = {x[0] for c in known for x in prizes.get(c, {}).get("items", [])} | set(was.values())
    for k in sorted(set(olden) | set(now) | set(HOW)):
        if k in known or k in have and k not in HOW or not (k in items or prizes.get(k, {}).get("items")):
            continue
        if k not in HOW:
            raise SystemExit("no words for %s %s, handed out in %s" % (k, items.get(k, prizes.get(k)), olden.get(k) or now.get(k)))
        how, at = HOW[k] if isinstance(HOW[k], tuple) else (HOW[k], None)
        before, after = at or olden.get(k, []), [] if k in OLD or k in have else at or now.get(k, [])
        if not all(a in areas for a in before + after) or not before:
            raise SystemExit("no such place for %s: %s %s" % (k, before, after))
        e = {"reward" if k[0] == "9" else "item": k, "how": how, "at": before}
        if after != before:
            e["now"] = after
        out.append(e)
    for k in sorted({m.upper() for s in old.values() for m in SOLD.findall(s)}):
        out.append(dict(item=k, how="Sold by the Cartographers' Guild", at=[a for a, s in sorted(old.items()) if k in {m.upper() for m in SOLD.findall(s)}], now=[]))
    return out, was
