"""Looks at the running game ten times a second, for what is over too quickly for the usual look once a second:
which magicks are cast, when the whole party is down, what comes out of a treasure, and how far the random numbers are."""
import time
import live, luck

ATTACK = "X150"
STAY = 1.0      # seconds without a new random number until an action counts as over
KINDS = {"3": "magicks", "4": "technicks"}


def treasure(chest, rolls, armlet):
    """what comes out of a treasure with these random numbers: ('gil', how much), ('item', id) or ('nothing', 0)"""
    if rolls[0] % 100 < chest["gilChance"]:
        most = chest["gil"][1 if armlet else 0]
        n = rolls[1] % most + 1 if most and chest.get("vary", 1) else most
        return ("gil", n) if n else ("nothing", 0)
    item = chest["rare" if armlet else "items"][0 if rolls[1] % 100 < (95 if armlet else 50) else 1]
    return ("nothing", 0) if item == "FFFF" else ("item", item)


class Watcher:
    def __init__(self, items, chests, acts=None):
        """items: the game's items. chests(area number): the area's id and its treasures. acts: what can be done besides, see parse_acts"""
        self.kinds = {i["act"]: (KINDS[i["id"][0]], i["id"]) for i in items.values() if i.get("act") is not None and i["id"][0] in KINDS}
        self.acts_known = acts or {}
        for x, (_, kind, *more) in self.acts_known.items():
            if kind in ("attack", "item", "summon", "esper"):  # the game counts only the attacks among these
                self.kinds[int(x[1:])] = ("attacks" if kind == "attack" else kind, more[0] if kind == "item" else x)
        self.chests = chests
        self.steps = 0        # how many random numbers were used since the app looks
        self.forget()

    def forget(self):
        """no save is loaded, or another one"""
        self.dice, self.drawn = luck.Counter(), None
        self.totals = self.there = self.bag = self.opened = self.stood = None
        self.who, self.asked, self.doing = [], 0, {}
        self.begun = []       # what somebody had begun a moment ago and is not doing any more: interrupted, or over between two looks
        self.due = {k: [0, 0.] for k in [*KINDS.values(), "attacks"]}  # what the game has counted, but nobody was seen doing yet, and since when
        self.down, self.low, self.chain = 0, {}, None  # for how many looks everybody is down, and each of them
        self.acts, self.used, self.moved = [], 0, 0.

    def look(self, g, progress, now):
        """one look; progress: where to note it"""
        clock, state = live.play_time(g), live.dice(g)
        n = self.dice.look(*state)
        if n:
            self.steps, self.used, self.moved = self.steps + n, self.used + n, now
        self.spells(g, progress, clock, now)
        self.habit(progress, now)
        self.treasures(g, progress, now)
        self.drawn = state
        self.mist(g, progress, clock)
        self.low = {c: 0 if up else self.low.get(c, 9) + 1 for c, up in live.standing(g).items()}
        for c, n in self.low.items():
            if n == 3:  # not just in the middle of loading something
                progress.cast(c, "KO", clock)
        self.down = self.down + 1 if self.low and all(self.low.values()) else 0
        if self.down == 3:
            progress.over(clock, live.area(g))

    def mist(self, g, progress, clock):
        """Quickenings follow each other in a chain; the game notes how many there were and which one was the last"""
        n, last = live.mist(g)
        was, self.chain = self.chain, n
        x = self.acts_known.get("X%d" % last)
        if was is not None and n not in (0, was) and x and x[1] in ("mist", "chain"):
            progress.cast(x[2] if x[1] == "mist" else "*", "X%d" % last, clock)

    def spells(self, g, progress, clock, now):
        """The game counts the magicks and technicks itself, but not which ones. So whenever it has counted one, it belongs to whoever carries one out."""
        if now - self.asked > 1 or not self.who:
            self.who, self.asked = live.fighters(g), now
        for c, at in self.who:
            try:
                act, step = live.action(g, at)
            except OSError:  # the list has moved
                self.who = []
                break
            was = self.doing.get(at)
            if not was or was["act"] != act or step < was["step"]:
                if was and not was["noted"] and 4 <= was["step"] < 9:
                    self.begun.append(was)
                was = self.doing[at] = dict(act=act, noted=False)
            was.update(step=step, who=c, seen=now)
            kind, what = self.kinds.get(act, ("", ""))
            if kind in ("item", "summon", "esper") and step >= 10 and not was["noted"]:
                was["noted"] = True
                (progress.hand(c, what) if kind == "item" else progress.cast(c, what, clock))
                self.acts.append(what)
        self.begun = [x for x in self.begun if now - x["seen"] < 2.5 and not x["noted"]]
        totals = live.totals(g)
        before, self.totals = self.totals or totals, totals
        for kind, due in self.due.items():
            more = totals[kind] - before[kind]
            if 0 < more < 20:
                due[:] = due[0] + more, now
            ready = sorted((x for x in self.doing.values() if not x["noted"] and x["step"] >= 9 and self.kinds.get(x["act"], ("",))[0] == kind), key=lambda x: -x["step"])
            if due[0] > len(ready) and now - due[1] > 1:  # over too quickly to be seen: then it was whoever had begun one
                ready += sorted((x for x in self.begun if self.kinds.get(x["act"], ("",))[0] == kind), key=lambda x: -x["step"])
            for x in ready[:due[0]]:
                x["noted"] = True
                due[0] -= 1
                what = self.kinds[x["act"]][1]
                progress.cast(x["who"], what, clock)
                self.acts.append("attack" if what == ATTACK else what)
            if due[0] and now - due[1] > 1:  # nobody was seen doing it
                self.acts += ["attack" if kind == "attacks" else "?"] * due[0]
                due[0] = 0
        progress.learned("totals", totals)

    def habit(self, progress, now):
        """how many random numbers an action takes: only known if nothing else happened before and after it"""
        if now - self.moved < STAY or not (self.used or self.acts):
            return
        if len(self.acts) == 1 and self.used and self.acts[0] != "?":
            moves = dict(progress.d["moves"])
            moves[self.acts[0]] = [*moves.get(self.acts[0], []), self.used][-8:]
            progress.learned("moves", moves)
        self.acts, self.used = [], 0

    def treasures(self, g, progress, now):
        """The game takes a mark away when a treasure is opened. What comes out is compared with what the random numbers said right before"""
        was = self.bag
        bag = self.bag = live.bag(g)  # before the marks: the game goes on in between, and what comes out must not be in the bag already when the mark goes
        there, area = {a: x[0] for a, x in live.treasures_there(g).items()}, live.area(g)
        if not self.stood or self.stood[0] != area:
            self.stood = area, now
        gone = self.there.get(area, 0) & ~there[area] if self.there and area in there and now - self.stood[1] > 2 else 0  # on the way in they are decided anew
        self.there = there
        if gone and self.drawn and gone & gone - 1 == 0:
            a, chests = self.chests(area)
            chest = next((c for c in chests if c.get("n") is not None and gone >> c["n"] & 1), None)
            if chest:
                self.opened = dict(a=a, chest=chest, rolls=luck.ahead(*self.drawn, 40), bag=was, at=now, armlet=live.armlets(g))
        o = self.opened
        if not o or not bag or not o["bag"]:
            return
        got = [("item", i) for i, n in bag[0].items() if n > o["bag"][0].get(i, 0)] or ([("gil", bag[1] - o["bag"][1])] if bag[1] > o["bag"][1] else [])
        if not got and now - o["at"] < 4:
            return
        got, self.opened = got[0] if got else ("nothing", 0), None
        said = [treasure(o["chest"], o["rolls"], x) for x in ([False, True] if o["armlet"] else [False])]
        # not what was said? Then look how many random numbers something else took in between
        late = next((n for n in range(38) if got in [treasure(o["chest"], o["rolls"][n:], x) for x in ([False, True] if o["armlet"] else [False])]), None)
        progress.learned("guesses", [*progress.d["guesses"], [o["a"], o["chest"].get("off", 0), int(time.time()), list(got if got in said else said[-1]), list(got), late]][-12:])

    def ahead(self, g, n):
        """for the page: where things are and what comes next"""
        area = live.area(g)
        there = live.treasures_there(g).get(area)
        return dict(on=True, rolls=luck.ahead(*live.dice(g), n), steps=self.steps, area=self.chests(area)[0], there=there, always=live.always_there(g), armlets=live.armlets(g), foes=live.near(g))
