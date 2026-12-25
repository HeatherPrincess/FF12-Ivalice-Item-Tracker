"""The player's playthroughs: each one keeps its own checklist, and a loaded save finds the one it belongs to.

my-progress/settings.json                          how the app looks, and which playthrough is open
my-progress/playthroughs/Seed 1234/progress.json   what was found in it, and the number the app knows it by
my-progress/playthroughs/Seed 1234/seed.json       the randomizer's files as they were for it (another seed may be installed by now)
my-progress/playthroughs/Seed 1234/game.json       what the running game said about shops and items

The folders are called like the playthroughs in the app. Until version 1.0 they had only their numbers.
"""
import copy, json, os, re, shutil, threading, time

KEEP = ("name", "mode", "seedFolder")          # what stays when a checklist is emptied
STORY = 6110                                   # how far the story is from the start on in the Open World Randomizer; elsewhere only at the end
SMALL, FITS, BETTER = 4, .5, .15               # see belongs()
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "defaults.json"), encoding="utf-8") as f:
    DEFAULTS = json.load(f)                    # the settings of a new installation


def fetch(path):
    """(content, was it damaged) - falls back to the version before; content is None when there is nothing"""
    damaged = False
    for p in (path, path + ".bak"):
        try:
            with open(p, encoding="utf-8") as f:
                return json.load(f), damaged
        except FileNotFoundError:
            continue
        except (OSError, ValueError):
            damaged = True
    return None, damaged


def store(path, content, backup=True, indent=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(content, f, ensure_ascii=False, indent=indent)
    if backup and os.path.exists(path):
        os.replace(path, path + ".bak")
    os.replace(path + ".tmp", path)


def folder_name(name):
    """a playthrough's name as Windows allows it for a folder"""
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "-", name).strip(" .-") or "Playthrough"
    return name + " -" if re.fullmatch(r"(?i)(con|prn|aux|nul|com\d|lpt\d)(\..*)?", name) else name


# ---------------------------------------------------------------- which playthrough does a save belong to?
def facts(now):
    """what a save holds that is hardly ever lost again: rewards, beaten bosses, magicks, technicks, espers and key items"""
    return {*now["checks"], *("b" + b for b in now["beaten"]), *(i for i in now["items"] if i[0] in "348C")}


def kind(now, story_bosses):
    """'openworld', 'story' or '' when it could be either"""
    if now["scenario"] < STORY:
        return "story"
    return "openworld" if len(story_bosses & set(now["beaten"])) < len(story_bosses) * .6 else ""


def fit(run, now, what, seed=""):
    """how well a save matches a playthrough, 0 to 1; None for a playthrough that has seen nothing yet.
    run["when"] says at which play time each fact was first there: as a negative number when it was there already as the app came."""
    F, T = facts(now), now["time"]
    when = run["when"] or {f: 0 for f in {*run["checks"], *("b" + b for b in run["beaten"]), *(i for i in run["most"] if i[0] in "348C")}}
    if not when:
        return None
    both, extra = F & set(when), len(F - set(when))
    if T < run["clock"]:  # an earlier save: it should have what was there by then, and nothing that came later
        then = {f for f, t in when.items() if abs(t) <= T}
        late = {f for f in both if when[f] > T + 60}
        good, bad = len(both) - .7 * len(late), len(then - F) + extra + .7 * len(late)
    else:  # played on: everything known should still be there. Much more on top is more likely somebody else's save
        good, bad = len(both), len(set(when) - F)
        if extra > 3 * max(len(both), 10):
            bad += extra / 3
    if good + bad < SMALL:  # too little to go by, then the clock decides
        score = .6 if T >= run["clock"] - 1800 else .3
    else:
        score = good / (good + bad)
    ours = "openworld" if run["mode"] == "openworld" else "story"
    if what and what != ours:
        score -= .3
    if ours == "openworld" and seed and run["seed"].get("id", seed) != seed:  # another seed is installed. The same save after randomizing again is possible, an earlier one hardly
        score -= .6 if T < run["clock"] - 60 else .3
    return score


def belongs(runs, current, now, what, new_game, seed=""):
    """id of the playthrough a loaded save belongs to, or '' for a new one"""
    own = fit(runs[current], now, what, seed)
    if new_game:  # started right now, while the app was watching
        return current if own is None else ""
    scores = {i: fit(r, now, what, seed) for i, r in runs.items() if i != current}
    best = max((i for i in scores if scores[i] is not None), key=lambda i: scores[i], default=None)
    if best and scores[best] >= FITS and scores[best] >= (own or 0) + BETTER:
        return best
    return current if own is None or own >= FITS else ""


# ---------------------------------------------------------------- how long was it really played?
AGAIN = 1800    # an older save this far back was hardly loaded because of a defeat


def tally(spent, clock, now):
    """The game's own clock is part of the save: after a defeat it goes back to where the save was. This one only goes up. It adds every step
    forward of the game's clock, also what was played while the app was closed, but never more than the time that has really passed.
    spent: [seconds in total, the game's clock at the last look, the highest it ever was, when the last look was]"""
    total, last, top, when = spent
    more = clock - last
    if last < top - AGAIN < clock:  # an older save was only visited, and this is the newest again
        more = clock - top
    return [total + max(0, min(more, now - when + 5)), clock, max(top, clock), now]


def guess(run):
    """the same for a playthrough from before the app had such a clock, from the times in its notes"""
    rows = sorted([(r[2], r[3]) for r in run["log"] if r[3]] + [(r[2], r[5]) for r in run["finds"] if len(r) > 5 and r[5]])
    if not rows:
        return []
    now, clock = rows[0]
    spent = [clock, clock, clock, now]
    for now, clock in rows[1:]:
        spent = tally(spent, clock, now)
    return spent


def mend(run):
    """the first versions also noted as lost what the older save holds itself: that was there again at the very moment it was loaded"""
    for r in [r for r in run["log"] if r[0] in ("back", "over") and len(r) > 5]:
        there = {x[2] for x in run["past"] if x[1] == "most" and x[0] == r[5].get("back")}
        left = [x for x in r[5].get("items", []) if x[1] != 1 or x[0] not in there]
        if len(left) < len(r[5].get("items", [])):
            r[5]["items"] = left
            if r[0] == "back" and not any(v for k, v in r[5].items() if k != "back"):
                run["log"].remove(r)


# ---------------------------------------------------------------- the checklists
class Progress:
    """What the player has found so far, playthrough by playthrough. `d` is the one that is open, `tracked` the one the game counts for.
    They differ while the player only looks at another one: then nothing is written to either.
    Saved after every change, with the previous version kept as a backup."""
    EMPTY = dict(version=2, name="", created=0, played=0, clock=0, seed={}, when={}, mode="", seedFolder="", items={}, most={}, areas=[], checks=[], beaten=[], chests={}, met=[],
                 notes={}, tags={}, shopSeen={}, revealed=[], last={}, finds=[], told=[], past=[], known=[], gil=[],
                 foes={}, log=[], casts={}, lately=[], totals={}, stay={}, moves={}, guesses=[], wanted=[], spent=[])
    QUIET = ("when", "seed", "past", "log", "casts", "lately", "totals", "stay", "moves", "guesses")  # what the page only asks for where it is shown
    OPEN = ("mode", "seedFolder", "items", "most", "areas", "checks", "beaten", "chests", "met", "notes", "tags", "shopSeen", "revealed", "last", "told", "wanted", "settings")  # what the page may change

    def __init__(self, folder, game):
        self.folder, self.game = folder, game
        self.map_ids = {e["mid"]: a for a, e in game["areas"].items()}
        self.story_bosses = {b["id"] for b in game["bosses"] if b["kind"] == "story"}
        self.is_hint = lambda i: "8100" <= i < "%04X" % (0x8100 + game["hints"])  # what a moogle told, kept by the game as a key item
        self.lock = threading.RLock()
        self.rev, self.problem = 0, ""
        self.held = None      # the items of the reading before, to notice new ones
        self.new_game = False  # a new game has just begun: all it holds was found a moment ago
        self.session = None   # what the save that is loaded right now has added, to be able to take it back: [[field, key, value before]]
        self.strange = False  # another save was loaded while the player was looking at a playthrough, so nobody knows yet whose it is
        self.next = ""        # an empty playthrough that is tracked as soon as the save that is loaded now is gone
        self.peeked = None    # what was revealed in the playthrough before the player only looked at it
        self.late = False     # what comes next was found while nothing was tracked, so where is not known
        self.hands = []       # who has used which item a moment ago
        self.loaded = None    # the play time of a save that was loaded just now
        self.undone = None    # what an earlier save took back, see go_back()
        self.gil = {}         # how much there was at the last look, for each playthrough
        self.shop = None      # the shop that was open at the last look
        self.stood = None     # (playthrough, area, play time) at the last look, to add up the time spent in each area
        self.notice = None    # the app changed the playthrough by itself: dict(run, was)
        self.flushed = 0
        self.folders = {}     # the folder of each playthrough that has one
        self.stuck = {}       # the name a folder should have had, but something held on to it. None: its number is not in it yet
        os.makedirs(folder, exist_ok=True)
        shared, broken = fetch(os.path.join(folder, "settings.json"))
        if shared is None:
            shared = self.move_in()
        self.settings = shared["settings"]
        self.runs, self.folders = {}, {}
        there = []
        for name in os.listdir(self.at()) if os.path.isdir(self.at()) else []:
            d, bad = fetch(os.path.join(self.at(), name, "progress.json"))
            broken = broken or bad
            if d:
                there.append((d, name, bad))
        for d, name, bad in sorted(there, key=lambda x: ("id" in x[0], x[1])):  # those from before have only their folder's number
            i = str(d.get("id", name))
            i = i if i.isdigit() and i not in self.folders else self.number()  # a copy made by hand becomes one of its own
            self.folders[i] = name
            if d.get("id") != i:                       # without it the folder must not get another name
                try:
                    if bad:
                        raise OSError
                    store(self.at(i, "progress.json"), dict(d, id=i), backup=False, indent=1)
                except OSError:
                    self.stuck[i] = None
        for d, i in sorted(((d, i) for d, name, _ in there for i, f in self.folders.items() if f == name), key=lambda x: int(x[1])):
            d.setdefault("finds", [[*r, "", ""] for r in d.get("recent", [])])  # until this version only the last ones were kept
            self.runs[i] = dict(copy.deepcopy(self.EMPTY), **{k: v for k, v in d.items() if k in self.EMPTY}, settings=self.settings)
            mend(self.runs[i])
        self.name_folders()
        if broken:
            self.problem = "Your progress file was damaged; the last good copy was loaded."
        self.id = shared.get("open", "")
        if self.id not in self.runs:
            self.id = max(self.runs, key=lambda i: self.runs[i]["played"], default="") or self.make()
        self.tracked = self.id

    def at(self, run=None, *path):
        """where a playthrough is kept, or all of them"""
        return os.path.join(self.folder, "playthroughs", *([] if run is None else [self.folders.get(run, "?")]), *path)

    def number(self):
        """for a new playthrough: one that none has, not even one whose files could not be read"""
        return str(max(map(int, [*self.runs, *self.folders, *(x for x in (os.listdir(self.at()) if os.path.isdir(self.at()) else []) if x.isdigit())]), default=0) + 1)

    def free(self, name, run):
        """the name for the folder of this playthrough, with a number if another folder is called like that"""
        used, own = {f.lower() for i, f in self.folders.items() if i != run}, self.folders.get(run, "").lower()
        new, n = name, 1
        while new.lower() in used or new.lower() != own and os.path.exists(os.path.join(self.at(), new)):
            n += 1
            new = "%s (%d)" % (name, n)
        return new

    def home(self, run):
        """the folder of a playthrough. A new one gets it with the first thing that is written"""
        if run not in self.folders:
            self.folders[run] = self.free(folder_name(self.names()[run]), run)
        return self.at(run)

    def name_folders(self):
        """calls every folder like its playthrough. If something holds on to one, it keeps its name until the next start"""
        names = {i: folder_name(n) for i, n in self.names().items()}
        left, patient = [i for i in self.folders if self.folders[i] != names[i] and self.stuck.get(i, "") not in (names[i], None)], True
        while left:
            later = []
            for i in left:
                old, new = self.folders[i], self.free(names[i], i)
                if new != names[i] and patient:  # another one may be about to give up that name
                    later.append(i)
                elif new != old:
                    try:
                        os.rename(os.path.join(self.at(), old), os.path.join(self.at(), new))
                        self.folders[i] = new
                    except OSError:
                        self.stuck[i] = names[i]
            left, patient = later, len(later) < len(left)

    def move_in(self):
        """progress from before there were playthroughs becomes the first one. Without any, the app was just installed."""
        old = os.path.join(self.folder, "progress.json")
        d, damaged = fetch(old)
        settings = d.pop("settings", {}) if d else copy.deepcopy(DEFAULTS)
        if d:
            self.folders["1"] = "1"
            store(self.at("1", "progress.json"), dict(d, id="1", version=2, created=int(time.time())), indent=1)
            store(os.path.join(self.folder, "settings.json"), dict(version=2, open="1", settings=settings), indent=1)
            for name, to in (("progress.json", "progress.json.bak"), ("from-game.json", "game.json")):
                if os.path.exists(os.path.join(self.folder, name)):
                    os.replace(os.path.join(self.folder, name), self.at("1", to))
            if os.path.exists(old + ".bak"):
                os.remove(old + ".bak")
            if damaged:
                self.problem = "Your progress file was damaged; the last good copy was loaded."
        return dict(open="1", settings=settings)

    @property
    def d(self):
        return self.runs[self.id]

    @property
    def looking(self):
        return self.id != self.tracked

    # ------------------------------------------------ files of the open playthrough
    def read(self, name):
        with self.lock:
            return fetch(self.at(self.id, name))[0]

    def write(self, name, content):
        with self.lock:
            store(os.path.join(self.home(self.id), name), content, backup=False)

    def written(self, name):
        """when, or 0"""
        try:
            return os.path.getmtime(self.at(self.id, name))
        except OSError:
            return 0

    def save(self, run=None):
        with self.lock:
            self.rev += 1
            run = run or self.id
            d = self.runs[run] if run != self.id or self.peeked is None else dict(self.d, revealed=self.peeked)
            store(os.path.join(self.home(run), "progress.json"), dict({k: v for k, v in d.items() if k != "settings"}, id=run), indent=1)
            if run in self.stuck and self.stuck[run] is None:
                del self.stuck[run]
            self.save_settings()
            self.name_folders()

    def save_settings(self):
        shared = dict(version=2, open=self.tracked, settings=self.settings)
        if getattr(self, "kept", None) != shared:
            store(os.path.join(self.folder, "settings.json"), shared, indent=1)
            self.kept = copy.deepcopy(shared)

    # ------------------------------------------------ choosing and changing playthroughs
    def make(self, **known):
        """adds an empty playthrough and returns its id"""
        i = self.number()
        self.runs[i] = dict(copy.deepcopy(self.EMPTY), created=int(time.time()), settings=self.settings, **known)
        return i

    def started(self, run=None):
        r = self.runs[run or self.id]
        return any(r[k] for k in ("when", "most", "items", "checks", "beaten", "chests", "met", "areas"))

    def names(self):
        out, used = {}, {}
        for i, r in self.runs.items():
            n = r["name"] or {"openworld": "Seed " + r["seed"]["number"] if r["seed"].get("number") else "Open World", "classic": "Randomizer", "vanilla": "Original Game"}.get(r["mode"], "New Playthrough")
            used[n] = used.get(n, 0) + 1
            out[i] = n if used[n] == 1 else "%s (%d)" % (n, used[n])
        return out

    def overview(self):
        names = self.names()
        return [dict(id=i, name=names[i], own=r["name"], mode=r["mode"], clock=r["clock"], spent=max(r["spent"][0] if r["spent"] else 0, r["clock"]), played=r["played"], checks=len(r["checks"]), beaten=len(r["beaten"]), started=self.started(i)) for i, r in self.runs.items()]

    def look(self, run):
        """shows another playthrough and touches neither. Nothing is tracked until the player goes back or calls it the right one"""
        with self.lock:
            if run not in self.runs:
                raise ValueError("unknown playthrough")
            if run == self.id:
                return
            if self.peeked is not None:
                self.d["revealed"] = self.peeked
            self.id = run
            self.peeked, self.late = (list(self.d["revealed"]), False) if self.looking else (None, True)
            self.rev += 1

    def track(self):
        """the player is sure: from now on the game counts for the playthrough that is open. The one from before stays as it was left"""
        with self.lock:
            self.tracked, self.peeked, self.held, self.strange, self.next, self.loaded, self.undone = self.id, None, None, False, "", None, None
            self.session = None if self.session is None else []
            self.save()

    def arrived(self):
        """another save was loaded, but the player is only looking at a playthrough"""
        with self.lock:
            self.strange, self.held, self.session = True, None, []

    def open(self, run):
        """shows and tracks another playthrough. While a save is loaded this says that it belongs there, so what it added elsewhere goes along."""
        with self.lock:
            if run not in self.runs:
                raise ValueError("unknown playthrough")
            self.look(self.tracked)
            if run == self.id:
                return
            was, taken = self.id, self.session is not None
            self.take_back()
            if was in self.runs and taken:
                self.save(was)
            self.id = self.tracked = run
            self.held, self.late, self.loaded, self.undone = None, False, None, None
            self.session = [] if taken else None
            self.save()

    def take_back(self):
        for field, key, old in reversed(self.session or []):
            there = self.d[field]
            if key is None:
                self.d[field] = old
            elif isinstance(there, list):
                if key in there:
                    there.remove(key)
            elif old is None:
                there.pop(key, None)
            else:
                there[key] = old
        if self.session is not None:
            self.session = []

    def rename(self, run, name):
        with self.lock:
            self.runs[run]["name"] = str(name).strip()[:60]
            self.save(run)

    def delete(self, run):
        with self.lock:
            if run not in self.runs:
                raise ValueError("unknown playthrough")
            if self.looking and run == self.tracked:
                raise ValueError("go back to it first")
            if self.looking and run == self.id:
                self.look(self.tracked)
            if run == self.id:
                rest = [i for i in self.runs if i != run] if self.session is None else []  # the save that is loaded belongs to none of the others
                self.open(max(rest, key=lambda i: self.runs[i]["played"]) if rest else self.make(mode=self.d["mode"], seedFolder=self.d["seedFolder"]))
            del self.runs[run]
            if run in self.folders:
                shutil.rmtree(self.at(run), ignore_errors=True)
                del self.folders[run]
                self.name_folders()
            if self.notice and run in self.notice.values():
                self.notice = None
            if self.undone and self.undone["run"] == run:
                self.undone = None
            self.rev += 1

    def reset(self):
        """empties the open playthrough"""
        with self.lock:
            self.runs[self.id] = dict(copy.deepcopy(self.EMPTY), created=int(time.time()), settings=self.settings, **{k: self.d[k] for k in KEEP})
            self.held = self.loaded = self.undone = None
            self.session = None if self.session is None else []
            self.save()

    def recognize(self, now, new_game=False, seed=""):
        """a save was loaded: opens the playthrough it belongs to. True if that is another one than before.
        seed: which seed of the Open World Randomizer is installed"""
        with self.lock:
            if self.looking:
                return False
            self.held, self.session, self.notice, self.strange = None, None, None, False
            what = kind(now, self.story_bosses)
            to, was = belongs(self.runs, self.id, now, what, new_game, seed), self.id
            mode = "openworld" if what == "openworld" and seed else "vanilla" if what == "story" and self.d["mode"] == "openworld" else ""
            if to != was:
                known = dict(mode=mode or self.d["mode"], seedFolder="" if mode else self.d["seedFolder"])
                spare = next((i for i in self.runs if not to and i != was and not self.started(i)), "")  # an empty one is waiting to be used
                self.id = self.tracked = to or spare or self.make()
                if not to:
                    self.d.update(known)
                self.notice, self.undone = dict(run=self.id, was=was, new=not to), None
                self.save()
            elif mode and mode != self.d["mode"] and not self.started():  # nothing noted yet: the save knows better than the options
                self.d["mode"] = mode
                self.save()
                was = None
            self.session, self.loaded = [], now["time"]
            if new_game:
                self.held, self.new_game = {}, True
            return self.id != was

    def leave(self):
        """no save is loaded any more"""
        with self.lock:
            if self.session is not None:
                self.session, self.held, self.strange, self.loaded = None, None, False, None
                self.save(self.tracked)
                if self.next == self.id:
                    self.track()
                self.next = ""

    # ------------------------------------------------ changes from the page
    def patch(self, changes):
        """changes: [[op, field, value...]] - add/remove for lists, set/unset for tables, put for single values"""
        with self.lock:
            if self.looking and any(c[1] not in ("settings", "revealed") for c in changes):
                raise ValueError("you are only looking at this playthrough")
            for op, field, *a in changes:
                if field not in self.OPEN:
                    raise ValueError("unknown field " + str(field))
                cur = self.d[field]
                if op == "add" and isinstance(cur, list):
                    if a[0] not in cur:
                        cur.append(a[0])
                elif op == "remove" and isinstance(cur, list):
                    if a[0] in cur:
                        cur.remove(a[0])
                elif op == "set" and isinstance(cur, dict):
                    cur[str(a[0])] = a[1]
                elif op == "unset" and isinstance(cur, dict):
                    if cur.pop(str(a[0]), None) and field == "most":  # taken off the list by hand
                        self.d["finds"] = [r for r in self.d["finds"] if r[0] != a[0] or r[3] == "s"]
                        self.d["when"].pop(a[0], None)
                        self.d["known"] = [i for i in self.d["known"] if i != a[0]] + [a[0]]
                elif op == "put" and isinstance(cur, str) and isinstance(a[0], str):
                    self.d[field] = a[0]
                else:
                    raise ValueError("bad change")
            if self.looking:
                self.save_settings()
                self.rev += 1
            else:
                self.save()

    # ------------------------------------------------ an earlier save
    FADES = ("most", "checks", "beaten", "chests", "finds", "when", "past", "known", "revealed", "clock", "gil", "foes", "log", "casts", "lately")

    def go_back(self, now, log):
        """A save was loaded that is older than what is noted here, after a defeat for example: forgets what came after its play time.
        What the player has learned stays: places, merchants, goods and hints. The game saves by itself on the way into another area, while
        the app needs a moment to notice things: what was found right before is in the save, but noted with a slightly later time."""
        d, t, has = self.d, now["time"], facts(now)
        kept = {i for i, n in now["items"].items() if n >= d["most"].get(i, n + 1)}
        # an item found right before: then the save holds as many as there were with it (the first notes lack that number)
        saved = lambda x: x[0] <= t + 3 and now["items"].get(x[2][:4], 0) >= x[5] if len(x) > 5 else x[2][:4] in kept
        gone = {f for f, w in d["when"].items() if f not in has and abs(w) > t + (3 if f[0] == "9" else 0)}
        late = [x for x in d["past"] if x[0] > t + (3 if x[1] == "chests" else 0) and not (x[1] != "chests" and saved(x))]
        was = {k: copy.deepcopy(d[k]) for k in self.FADES}
        gains = [g for g in d["gil"] if g[3] <= t or g[3] <= t + 3 and now.get("gil", 0) >= g[4]]
        fact = lambda r: {"boss": "b" + r[1], "check": r[1], "item": r[1]}.get(r[0])
        d["log"] = [r for r in d["log"] if r[0] in ("over", "back", "area") or (fact(r) not in gone if fact(r) else r[3] <= t + 3)]
        for clock, key in d["lately"]:
            if clock > t and key in d["casts"] and not key.endswith(":KO"):  # a defeat stays a defeat
                d["casts"][key] -= 1
        d["casts"], d["lately"] = {k: n for k, n in d["casts"].items() if n > 0}, [x for x in d["lately"] if x[0] <= t]
        for k, (n, first, lasts) in list(d["foes"].items()):  # how many there are is what the game says; only the times are ours
            if k not in now.get("foes", {}):
                del d["foes"][k]
            else:
                d["foes"][k] = [min(n, now["foes"][k]), first if first and first[1] <= t + 3 else None, [x for x in lasts if x[1] <= t + 3]]
        d["gil"] = gains
        log += [[k, None, v] for k, v in was.items() if v != d[k] or gone or late]
        if not gone and not late:  # only some gil or enemies: nothing worth a message
            return False
        for _, field, key, old, *_ in reversed(late):
            if field == "finds":
                d["finds"] = sorted([r for r in d["finds"] if r[0] + r[3] != key] + ([old] if old else []), key=lambda r: r[2])
            elif old is None:
                d[field].pop(key, None)
            else:
                d[field][key] = old
        d["checks"], d["beaten"] = [c for c in d["checks"] if c not in gone], [b for b in d["beaten"] if "b" + b not in gone]
        for f in gone:
            if not self.is_hint(f):
                d["most"].pop(f, None)
        d["when"], d["past"], d["clock"] = {f: w for f, w in d["when"].items() if f not in gone}, [[min(x[0], t), *x[1:]] for x in d["past"] if x not in late], t
        got = {}  # how many of each item were found after that save
        for x in late:
            if x[1] == "finds":
                got[x[2][:4]] = got.get(x[2][:4], 0) + (x[4] if len(x) > 4 else 1)
        self.undone = dict(run=self.id, was=was, told=False, got=got, gil=max(0, self.gil.get(self.id, 0) - now.get("gil", 0)))
        return True

    def tell_lost(self, now):
        """notes in the log what an earlier save took back. Only once the save itself was looked through: what the app saw for the first time
        after the play time of that save can be in there all the same, for example when the app is new and a later save was loaded first"""
        d, t = self.d, now["time"]
        lost = {k: v for k, v in (self.lost() or {}).items() if v}
        if lost:  # for the page of this Game Over: how many treasures of which area, and the play time of the save
            rooms = [k.split(":")[0] for k in lost.pop("chests", [])]
            lost.update(rooms={a: rooms.count(a) for a in dict.fromkeys(rooms)}, back=t)
            over = next((r for r in reversed(d["log"]) if r[0] == "over" and r[3] > t and len(r) == 5), None)
            if over:
                over.append(lost)
            else:
                d["log"].append(["back", "", int(time.time()), t, self.map_ids.get(now["area"], ""), lost])

    def missed(self):
        """what an earlier save took back and what is still missing: (items, rewards, bosses)"""
        u, d = self.undone, self.d
        if not u or u["run"] != self.id:
            return [], [], []
        return [i for i, n in u["was"]["most"].items() if n > d["most"].get(i, 0) and (i[0] in "18" or i not in d["most"])], [c for c in u["was"]["checks"] if c not in d["checks"]], [b for b in u["was"]["beaten"] if b not in d["beaten"]]

    def lost(self):
        """the same for the page, with how many of each item are still missing, or None"""
        u, d = self.undone, self.d
        if not u or u["told"] or u["run"] != self.id:
            return None
        items, checks, beaten = self.missed()
        out = dict(items=[[i, n] for i, n in {**dict.fromkeys(items, 1), **u["got"]}.items() if n > 0 and not self.is_hint(i)],
                   checks=checks, beaten=beaten, chests=[k for k in u["was"]["chests"] if k not in d["chests"]], gil=u["gil"])
        return out if any(out[k] for k in ("items", "checks", "beaten", "chests")) else None

    def bring_back(self):
        """the save was not an earlier one of this playthrough after all: puts back what it took, next to what came since"""
        with self.lock:
            if not self.undone or self.undone["run"] != self.id or self.looking:
                return
            d, was, self.undone = self.d, self.undone["was"], None
            if self.session is not None:
                self.session += [[k, None, copy.deepcopy(d[k])] for k in self.FADES]
            for k in ("checks", "beaten"):
                d[k] = was[k] + [x for x in d[k] if x not in was[k]]
            for i, n in was["most"].items():
                d["most"][i] = max(n, d["most"].get(i, 0))
            d["chests"], d["when"] = {**{k: v for k, v in was["chests"].items() if v != 2}, **d["chests"]}, {**was["when"], **d["when"]}
            rows = {}
            for r in sorted(was["finds"] + d["finds"], key=lambda r: r[2]):
                rows.pop(r[0] + r[3], None)
                rows[r[0] + r[3]] = r
            d["finds"] = list(rows.values())
            d["past"] = sorted(was["past"] + [x for x in d["past"] if x not in was["past"]], key=lambda x: x[0])
            d["gil"] = sorted(was["gil"] + [g for g in d["gil"] if g not in was["gil"]], key=lambda g: g[2])[-9:]
            d["clock"] = max(was["clock"], d["clock"])
            plain = lambda r: [r[0], r[1]]  # of the milestones only those that did not happen a second time; how the save got lost is no story any more
            back = [r[:5] for r in was["log"] if r[0] == "over" or plain(r) not in [plain(x) for x in d["log"]]]
            d["log"] = sorted(back + [r for r in d["log"] if r[0] not in ("over", "back")], key=lambda r: r[2])
            d["casts"] = {k: max(n, d["casts"].get(k, 0)) for k, n in {**d["casts"], **was["casts"]}.items()}
            d["lately"] = sorted(was["lately"] + [x for x in d["lately"] if x not in was["lately"]])
            d["foes"] = {**d["foes"], **was["foes"]}
            self.save()

    # ------------------------------------------------ news from the game
    def note(self, rows, log):
        """adds to the list of finds: [item, how many, when, how: '' found, 'b' bought, 's' seen in a shop, where: an area or a shop, play time].
        The newest is last, and every item is there once for each how, so the list stays short"""
        if not any(x[0] == "finds" for x in log):
            log.append(["finds", None, self.d["finds"]])
        same = {(r[0], r[3]) for r in rows}
        self.d["finds"] = [r for r in self.d["finds"] if (r[0], r[3]) not in same] + rows

    def keep(self, field, log):
        """notes what a list was like before this session changes it, to be able to take the session back"""
        if not any(x[0] == field and x[1] is None for x in log):
            log.append([field, None, copy.deepcopy(self.d[field])])

    def happened(self, kind, key, clock, area, log):
        """a milestone: [boss, check, item, area, party, win or over, which one, when, play time, area]"""
        self.keep("log", log)
        self.d["log"] = self.d["log"][-4999:] + [[kind, key, int(time.time()), clock, area or ""]]

    def slain(self, foes, clock, area, first, log):
        """how many of each kind of enemy were defeated: {number: [how many, the first one, the last few]}, each with [when, play time, area].
        The first one is only known if the app saw it"""
        d = self.d
        for k, n in foes.items():
            row = d["foes"].get(k)
            if row and row[0] == n:
                continue
            self.keep("foes", log)
            had, start, lasts = row or [0, None, []]
            if n > had and not first:
                mark = [int(time.time()), clock, area or ""]
                start, lasts = start or (mark if not had else None), lasts[-4:] + [mark]
            d["foes"][k] = [n, start, lasts]

    def cast(self, who, what, clock):
        """somebody has used a magick, a technick or an item. Without a new number for the page: it asks by itself where it shows this"""
        with self.lock:
            if self.looking or self.session is None:
                return
            key = "%s:%s" % (who, what)
            self.keep("casts", self.session)
            self.keep("lately", self.session)
            self.d["casts"][key] = self.d["casts"].get(key, 0) + 1
            self.d["lately"] = self.d["lately"][-1999:] + [[clock, key]]

    def hand(self, who, what):
        """somebody uses an item: whether it is gone afterwards shows with the next look at the bag"""
        with self.lock:
            self.hands = [*self.hands[-19:], (what, who, time.time())]

    def by(self, what):
        """who has used this item just now? '-' if nobody was seen, in the menu for example"""
        x = next((x for x in self.hands if x[0] == what and time.time() - x[2] < 15), None)
        if x:
            self.hands.remove(x)
        return x[1] if x else "-"

    def over(self, clock, area):
        """everybody was defeated"""
        with self.lock:
            if not self.looking and self.session is not None:
                self.happened("over", "", clock, self.map_ids.get(area), self.session)
                self.save()

    def learned(self, field, value):
        """what the app finds out about the random numbers while it watches"""
        with self.lock:
            if not self.looking:
                self.d[field] = value

    def absorb(self, now, chests=None, goods=(), listed=None):
        """remember new things seen in the running game. chests: {area: its treasures}, if their marks count for one area only.
        goods: what the merchant sells whose shop is open. listed: (every treasure in the game's own list, the places of the opened ones in it).
        A treasure is marked with 2 if that list has it, so it can be taken back when an older save is loaded, and with True by hand or by area"""
        with self.lock:
            if self.looking:
                return
            log, clock = self.session if self.session is not None else [], now.get("time", 0)
            before, back = len(log), None
            if self.loaded is not None:
                u = self.undone if self.undone and self.undone["run"] == self.id else None
                if u and self.loaded > self.d["clock"] + 5:  # forward again: the newer save from before?
                    there = [x in now[k] for k, l in zip(("items", "checks", "beaten"), self.missed()) for x in l]
                    if there and (all(there) or sum(there) * 2 >= len(there) and self.loaded < u["was"]["clock"] + 5):
                        self.bring_back()
                if self.loaded < self.d["clock"]:
                    back = self.undone if self.go_back(now, log) else None
                self.loaded = None
            d, most = self.d, self.d["most"]
            first, a, shop, t = self.held is None, self.map_ids.get(now["area"]), now.get("shop"), int(time.time())

            def remember(field, key, old, *n):  # to be able to go back to this moment
                if not any(x[0] == "past" for x in log):
                    log.append(["past", None, d["past"]])
                d["past"] = d["past"][-2999:] + [[clock, field, key, old, *n]]

            def add(field, value, kind=""):
                if value not in d[field]:
                    d[field].append(value)
                    log.append([field, value, None])
                    if kind and not first:
                        self.happened(kind, value, clock, a, log)

            def put(field, key, value):
                log.append([field, key, d[field].get(key)])
                d[field][key] = value

            how, where = ("", "" if self.late else a or "") if shop is None else ("b", str(shop))
            new = [] if first else [[i, n - self.held.get(i, 0), t, how, where, clock] for i, n in now["items"].items() if n > (most.get(i, 0) if i[0] == "1" else self.held.get(i, 0)) and not self.is_hint(i)]
            if len(new) > 12 and not self.new_game:  # so much at once is another save
                new = []
            self.new_game = False
            known = {r[0] for r in d["finds"] if r[3] == "s"}
            new += [[i, 1, t, "s", str(shop), clock] for i in dict.fromkeys(reversed(goods)) if i not in known and not most.get(i) and i not in now["items"] and self.game["items"].get(i, {}).get("cat") != "Gambit"]
            for r in new:
                if r[3] != "s":  # goods that were seen stay known
                    remember("finds", r[0] + r[3], next((x for x in d["finds"] if x[0] == r[0] and x[3] == r[3]), None), r[1], now["items"][r[0]])
                    if self.undone and r[0] in self.undone["got"]:  # found again
                        self.undone["got"][r[0]] -= r[1]
            if new:
                self.note(new, log)
            gil = now.get("gil", 0)
            more = 0 if first or shop is not None or self.shop is not None else gil - self.gil.get(self.id, gil)  # what a merchant pays is no find
            if more > 0:  # the last few: [how much, where, when, play time, how much there was with it]
                log.append(["gil", None, d["gil"]])
                d["gil"] = d["gil"][-8:] + [[more, where, t, clock, gil]]
            if not first and shop is None and self.shop is None:  # potions and the like that were used up
                for i, n in self.held.items():
                    for _ in range(n - now["items"].get(i, 0) if i[0] == "0" and n - now["items"].get(i, 0) < 9 else 0):
                        self.cast(self.by(i), i, clock)
            self.held, self.late, self.gil[self.id], self.shop = now["items"], False, gil, shop
            if self.stood and self.stood[:2] == (self.id, a) and 0 < clock - self.stood[2] < 60:
                d["stay"][a] = d["stay"].get(a, 0) + clock - self.stood[2]
            self.stood = (self.id, a, clock) if a else None
            self.slain(now.get("foes", {}), clock, a, first, log)
            news = {**now, "stuff": {i: n for i, n in now["items"].items() if i[0] == "2"}}  # the loot in the bag, for the Bazaar
            last = {k: news[k] for k in ("scenario", "rank", "area", "victory", "party", "sold", "bought", "offered", "stuff") if news.get(k) not in (None, [], {}) or k in ("sold", "bought", "offered", "stuff") and d["last"].get(k)}
            if not first:
                for p in last.get("party", []):
                    if d["last"].get("party") and p["c"] not in [x["c"] for x in d["last"]["party"]]:
                        self.happened("party", str(p["c"]), clock, a, log)
                if last.get("victory") and not d["last"].get("victory"):
                    self.happened("win", "", clock, a, log)
            if last.get("victory"):  # from now on nothing needs to be hidden, also when an earlier save is loaded
                add("revealed", "won")
            for k, v in last.items():
                if v is not None and d["last"].get(k) != v:
                    put("last", k, v)
            for i, n in now["items"].items():
                if n > most.get(i, 0):
                    if i[0] in "8C" and not first and not most.get(i) and not self.is_hint(i):
                        self.happened("item", i, clock, a, log)
                    remember("most", i, most.get(i), 0, n)
                    put("most", i, n)
            for field, kind in (("checks", "check"), ("beaten", "boss")):
                for c in now[field]:
                    add(field, c, kind)
            if a:
                add("areas", a, "area")
                for c in (chests or {}).get(a, []) if not listed else []:
                    k = "%s:%d" % (a, c["off"])
                    if c["flag"] in now.get("chests", []) and k not in d["chests"]:
                        remember("chests", k, None)
                        put("chests", k, True)
            if listed:
                on = set(listed[1])
                for i, k in enumerate(listed[0]):
                    if k and i in on and d["chests"].get(k) != 2:
                        put("chests", k, 2)
                    elif k and i not in on and d["chests"].get(k) == 2:
                        log.append(["chests", k, d["chests"].pop(k)])
                        add("revealed", "chest:" + k)  # closed again, but the player knows what is inside
            if shop is not None and shop < len(self.game["shops"]):
                add("met", str(shop))
            for f in facts(now) - set(d["when"]):
                put("when", f, -max(clock, 1) if first else clock)
            if back:
                items, rewards, _ = self.missed()
                for i in items:
                    if i not in most:
                        add("known", i)
                for k in [*rewards, *("chest:" + k for k in back["was"]["chests"] if k not in d["chests"])]:
                    add("revealed", k)
                self.tell_lost(now)
            changed = bool(new) or len(log) > before
            if clock:
                if not any(x[0] == "spent" for x in log):
                    log.append(["spent", None, d["spent"]])
                d["spent"] = tally(d["spent"] or guess(d) or [clock, clock, clock, t], clock, t)
                d["spent"][0] = max(d["spent"][0], clock)
            if clock > d["clock"]:
                if not any(x[0] == "clock" for x in log):
                    log.append(["clock", None, d["clock"]])
                d["clock"] = clock
                changed = changed or clock > self.flushed + 60 or clock < self.flushed
            if changed:
                self.flushed = clock
                d["played"] = int(time.time())
                self.save()
