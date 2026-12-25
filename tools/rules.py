"""The Open World Randomizer's own rules (0.8.2 and newer), turned into what app/web/logic.js reads.
The Randomizer describes the world as places with ways between them; a place counts like something you own once you can get there."""
import re

FREE = {"Initial"}  # places anyone can walk to from the start; no rule mentions them
SPECIAL = {  # how a place is called when it is something to reach
    "Dalmasca Estersand North": "the North of the Dalmasca Estersand", "Mosphoran Highwaste Upper": "the upper Mosphoran Highwaste", "Salikawood NW": "the North-West of the Salikawood",
    "Golmore Jungle NW": "the North of Golmore Jungle", "Golmore Jungle S": "the South of Golmore Jungle", "Golmore Jungle E": "the East of Golmore Jungle",
    "Henne Mines Deep": "the depths of the Henne Mines", "Henne Mines Feywood": "the Feywood exit of the Henne Mines", "Great Crystal Deep": "the depths of the Great Crystal", "Giruvegan End": "the end of Giruvegan",
    "Sochen Cave Palace N": "the north entrance of Sochen Cave Palace", "Sochen Cave Palace S": "the south entrance of Sochen Cave Palace", "Sochen Cave Palace Middle": "the inside of Sochen Cave Palace",
    "Zertinan Caverns N": "the North of the Zertinan Caverns", "Zertinan Caverns Connector N": "the northern passage of the Zertinan Caverns", "Zertinan Caverns NW": "the North-West of the Zertinan Caverns",
    "Zertinan Caverns NE": "the North-East of the Zertinan Caverns", "Zertinan Caverns S": "the South of the Zertinan Caverns", "Zertinan Caverns Center": "the Center of the Zertinan Caverns",
    "Nam-Yensa Sandsea Belito": "the Withering Shores", "Barheim Passage Story": "Barheim Passage, by way of the palace", "Barheim Passage Shop": "Burrogh in Barheim Passage", "Pharos of Ridorana": "the Pharos", "Pharos of Ridorana Subterra": "the Pharos Subterra",
    "Strahl": "the Strahl", "Skyferry": "a Skyferry", "Royal Palace": "the Royal Palace", "Dreadnought Leviathan": "the Leviathan", "Clan Hall": "the Clan Hall", "Great Crystal": "the Great Crystal", "Feywood": "the Feywood", "Salikawood": "the Salikawood",
    "Tomb of Raithwall": "the Tomb of Raithwall", "Stilshrine of Miriam": "the Stilshrine of Miriam", "Necrohol of Nabudis": "the Necrohol of Nabudis", "Nabreus Deadlands": "the Nabreus Deadlands", "Phon Coast": "the Phon Coast", "Paramina Rift": "the Paramina Rift",
    "Tchita Uplands": "the Tchita Uplands", "Cerobi Steppe": "the Cerobi Steppe", "Mosphoran Highwaste": "the Mosphoran Highwaste", "Henne Mines": "the Henne Mines", "Lhusu Mines": "the Lhusu Mines", "Ogir-Yensa Sandsea": "the Ogir-Yensa Sandsea",
    "Nam-Yensa Sandsea": "the Nam-Yensa Sandsea", "Ridorana Cataract": "the Ridorana Cataract", "Bahamut": "the Bahamut", "Nalbina Dungeon": "the Nalbina Dungeons", "Giza Plains Rains": "the Giza Plains in the Rains"}
SHORT = re.compile(r" (NW|NE|N|S|E|Center|Middle|Connector N|End|Deep|Upper|North|Story|Shop|Belito|Feywood|Subterra)$")
ZONE = {"Clan Hall": "Rabanastre", "Aerodrome": "Rabanastre", "Skyferry": "Rabanastre", "Great Crystal": "Giruvegan", "Giza Plains Dry": "Giza Plains (Dry)", "Giza Plains Rains": "Giza Plains (Rains)", "Pharos of Ridorana": "Pharos: First Ascent",
        "Pharos of Ridorana Subterra": "Pharos: Subterra", "Royal Palace": "Royal Palace of Rabanastre", "Feywood": "The Feywood"}
SAME = {"Garamsythe Waterway Story": "Royal Palace"}  # the escape from the palace, a place of its own only in the treasure list


def parse(text):
    """'AND(I(8071)|A(Jahara))' -> ('AND', [('I', ['8071']), ('A', ['Jahara'])])"""
    i = 0

    def node():
        nonlocal i
        m = re.compile(r"[^(|)]*").match(text, i)
        i = m.end()
        if i >= len(text) or text[i] != "(":
            return m[0]
        args = []
        while text[i] != ")":
            i += 1
            args.append(node())
        i += 1
        return m[0], args
    out = node()
    if i != len(text):
        raise ValueError("cannot read the rule " + text)
    return out


def simple(n):
    """the same rule in the app's words; None: nothing to do"""
    if isinstance(n, str):
        return n
    f, a = n
    if f == "A":
        return None if a[0] in FREE else ("I", [SAME.get(a[0], a[0])])
    if f in ("C", "T"):  # so many espers, so many trophies
        return "I", a
    if f == "F":  # an option of the seed. The advanced chocobo rides are possible either way
        return None
    if f == "I":
        return n
    if f == "SELECT":
        return f, [a[0]] + [simple(x) for x in a[1:]]
    if f not in ("AND", "OR"):
        raise ValueError("unknown rule " + f)
    parts = [simple(x) for x in a]
    if f == "OR" and None in parts:
        return None
    parts = [x for x in parts if x is not None]
    flat = [y for x in parts for y in (x[1] if x[0] == f else [x])]
    flat = [x for k, x in enumerate(flat) if x not in flat[:k]]
    return None if not flat else flat[0] if len(flat) == 1 else (f, flat)


def text(n):
    return "" if n is None else n if isinstance(n, str) else "%s(%s)" % (n[0], "|".join(map(text, n[1])))


def at(place, req):
    """being at a place and having what is asked for there"""
    return text(simple(("AND", [("A", [place])] + ([parse(req)] if req else []))))


def read(rows):
    """-> (places, logic): {name: {label, short, zone}} and [{area, name, req, gives, traits}]"""
    ways = [(c["From"], c["To"], c["Requirements"], c["Name"]) for c in rows("areaConnections.csv")]
    ways += [(c["To"], c["From"], c["Requirements"], c["Name"]) for c in rows("areaConnections.csv") if c["Traits"] == "BothWays"]
    grown = True
    while grown:
        new = {b for a, b, r, _ in ways if a in FREE and not r} - FREE
        FREE.update(new)
        grown = bool(new)
    logic = [dict(area=a, name=n, req=at(a, r), gives=[b], traits="Way") for a, b, r, n in ways if b not in FREE]
    for r in rows("fakeChecks.csv"):
        logic.append(dict(area=r["Areas"], name=r["Name"], req=at(r["Areas"], r["Requirements"]), gives=[x for x in r["Fake Items"].split("|") if x], traits=r["Traits"]))
    for i in rows("items.csv"):
        for kind in {"Esper"} & {i["Category"]} | {"Trophy"} & set(i["Traits"].split("|")):
            logic.append(dict(area="", name=i["Name"], req="I(%s)" % i["ID"].upper(), gives=[kind], traits="Count"))
    places = {}
    for p in [r["Name"] for r in rows("areas.csv") if r["Name"] not in ("Initial", "Starting Items")] + list(SAME):
        short = SHORT.sub("", p)
        places[p] = dict(label=SPECIAL.get(p, "the %s Skyferry" % p[:-9].replace(" <-> ", "–") if p.endswith(" Skyferry") else p), short=short, zone=ZONE.get(p) or ZONE.get(short) or short, **({"free": 1} if p in FREE else {}))
    return places, logic
