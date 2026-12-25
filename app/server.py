"""FF12 Ivalice Item Tracker: a small local web app. Standard library only; it listens on this computer only."""
import base64, glob, hashlib, json, os, re, secrets, struct, subprocess, sys, threading, time, traceback, urllib.request, webbrowser, zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.environ.get("FF12_COMPANION_HOME") or os.path.join(os.path.dirname(HERE), "my-progress")


def note_down(*error):
    """why the app could not start: without a console nobody would see it. The starter points at this file"""
    os.makedirs(HOME, exist_ok=True)
    with open(os.path.join(HOME, "error.txt"), "w", encoding="utf-8") as f:
        traceback.print_exception(*error, file=f)
    sys.__excepthook__(*error)


if __name__ == "__main__":
    sys.excepthook = note_down
sys.path.insert(0, HERE)
import about, ask, live, pictures, report, seed, watch
from playthroughs import Progress

WEB = os.path.join(HERE, "web")
PICTURES = os.path.join(HOME, "pictures")
PORT = int(os.environ.get("FF12_COMPANION_PORT", "8712"))
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".json": "application/json; charset=utf-8", ".ico": "image/x-icon"}
TOKEN = secrets.token_hex(16)
BUILD = str(max(os.stat(p).st_mtime_ns for d in ("*.py", "data/*.json", "web/*.*") for p in glob.glob(os.path.join(glob.escape(HERE), d))))  # changes with every update

with open(os.path.join(HERE, "data", "game.json"), "rb") as f:
    GAME_BYTES = f.read()
GAME = json.loads(GAME_BYTES)
GAME_FOLDER = ""
drawn = False  # are the pictures there?


progress = None  # read in main(), once no older copy of the app can write to the files any more
# what the player's game contains: read from the randomizer's files, and from the running game itself, which always wins
file_data, game_data = {}, {}
seed_data, seed_info = {}, dict(root=None, found=[], error="", rev=0, stamp=0, unused=False, other=False, number="", version="")
live_now = dict(state="off", message="", data=None, rev=0)


def find_pictures():
    """the game's own pictures and texts are not part of the app: it makes them from the player's game, once"""
    global GAME_BYTES, GAME_FOLDER, drawn
    kept = pictures.made(PICTURES)
    if not GAME_FOLDER and kept and os.path.isfile(os.path.join(kept["game"], "FFXII_TZA.vbf")):
        GAME_FOLDER = kept["game"]
    if not kept and GAME_FOLDER:
        try:
            kept = pictures.make(GAME_FOLDER, PICTURES, GAME)
        except (OSError, ValueError, LookupError, AssertionError, struct.error, zlib.error) as e:
            print("The pictures could not be made: %r" % e, flush=True)
            report.note(e, "pictures")
    if kept:
        for c, x in kept["texts"].items():
            GAME["items"][c]["help"] = x
        GAME_BYTES = json.dumps(GAME, ensure_ascii=False, separators=(",", ":")).encode()
    drawn = bool(kept)


def installed():
    """(folder, which seed it is) for the open playthrough: from the folder it names, otherwise from the game folder"""
    root = seed.locate(progress.d["seedFolder"] or (GAME_FOLDER if progress.d["mode"] in ("openworld", "classic") else ""))
    return root, seed.identity(root) if root else {}


def open_world_seed():
    """which seed of the Open World Randomizer the game would load, or ''"""
    root = os.path.join(GAME_FOLDER, "rando")
    return seed.identity(root)["id"] if GAME_FOLDER and os.path.isdir(os.path.join(root, "ps2data")) else ""


def load_seed(take=False):
    """what the open playthrough knows about its seed. Once it has begun it keeps its seed, even if another one is installed later or none,
    unless the game was seen running it with the new files (take). While the player only looks at it nothing is written"""
    global file_data, game_data
    with progress.lock:
        run, folder = progress.d, progress.d["seedFolder"]
        root, who = installed()
        mine, looking = run["seed"].get("id"), progress.looking
        other = bool(mine) and who.get("id") != mine and (looking or progress.started()) and run["mode"] != "vanilla" and not take
        copy = progress.read("seed.json") if other else None
        if copy or other and looking:
            file_data = copy or {}
        else:
            file_data = json.loads(json.dumps(seed.load(root, GAME))) if root else {}
            if root and not looking:
                progress.write("seed.json", file_data)
            if run["seed"] != who and not looking:
                run["seed"] = who
                progress.save()
        game_data = progress.read("game.json") or {}
        # what the game said was about another seed? Files from before there were playthroughs do not tell, there the time decides
        if game_data and (game_data["seed"] != run["seed"].get("id", "") if "seed" in game_data else root and seed.stamp(root) > progress.written("game.json")):
            game_data = {}
        seed_info.update(root=root, stamp=seed.stamp(root) if root else 0, found=file_data.get("found", []), other=bool(copy), number=run["seed"].get("number", ""), version=(re.search(r"\bv(\d[\w.]*)", run["seed"].get("id", "")) or ["", ""])[1],
                         unused=not root and not folder and bool(open_world_seed()), error="No randomizer files (a ps2data folder) were found there." if folder and not root else "")
        combine()


def new_seed():
    """has another seed been made since the files were read?"""
    root, _ = installed()
    return root != seed_info["root"] or root and seed.stamp(root) != seed_info["stamp"]


def combine():
    global seed_data
    d = {k: v for k, v in file_data.items() if k != "found"}
    if game_data:
        for k in ("equipment", "shops", "licenses", "prizes", "bazaar", "chances"):
            d.pop(k, None)
        d.update(game_data["parts"], sure=True)
        if "licenses" in d:  # its name and which job can learn it are not part of the table
            source = file_data.get("licenses") or GAME["licenses"]
            d["licenses"] = [dict(l, name=source[i]["name"], jobs=source[i].get("jobs", [])) if i < len(source) else dict(l, jobs=[]) for i, l in enumerate(d["licenses"])]
    seed_data = d
    seed_info.update(live=bool(game_data), changed=sorted(game_data.get("parts", {})), rev=seed_info["rev"] + 1)


def read_tables(g, at):
    """what the running game itself says about items, shops, licences, rewards and the bazaar; kept, so it stays known while the game is closed"""
    global game_data
    try:
        new = dict(parts=seed.from_game({n: (live.table(g, a), a & 0xFFFFFFFF) for n, a in at.items()}, GAME))
    except (struct.error, ValueError, IndexError):
        return  # another version of the game: carry on with the files
    with progress.lock:
        new = json.loads(json.dumps(dict(new, seed=progress.d["seed"].get("id", ""))))
        if new != game_data:
            game_data = new
            progress.write("game.json", new)
            combine()


def on_sale(now):
    """what the merchant sells whose shop is open right now"""
    stages = seed_data.get("shops") or ([] if progress.d["mode"] != "vanilla" and not seed_data.get("sure") else [s["stages"] for s in GAME["shops"]])
    i = now.get("shop")
    if i is None or i >= len(stages):
        return []
    return [x for kind, least, ids in stages[i] if not kind or now["scenario" if kind == "story" else "rank"] >= least for x in ids]


class Follower:
    """keeps reading the game while it runs"""
    def __init__(self):
        self.g = self.last = self.tables = None
        self.known = True  # is it the version of the game this app was made for?
        self.fresh = None  # the opening of a new game was seen: (play time, when). Kept for a while, as the way out of it can look like the title screen
        self.lose()

    def lose(self):
        """no save is loaded (any more)"""
        self.before = self.older = self.since = None
        self.playing, self.scenes = "", 0

    def jumped(self, d, now):
        """is this another save than a moment ago? Then the play time went back, or far ahead"""
        t, at = self.since
        return d["time"] < t - 5 or d["time"] > t + 10 * (now - at) + 30

    def begun(self, d, now):
        """is this the game whose opening was on a moment ago?"""
        t, at = self.fresh or (0, 0)
        return bool(self.fresh) and 0 <= d["time"] - t < 900 and now - at < d["time"] - t + 180

    def listed(self, now):
        """(every treasure in the running game's own list, the places of the opened ones in it), or None if there is no such list or it is about other files"""
        if not seed_data.get("chestsByArea"):  # the original marks, which count for the whole game
            rooms = seed_data.get("chests") or ({a: e["chests"] for a, e in GAME["areas"].items()} if progress.d["mode"] == "vanilla" else {})
            once = [("%s:%d" % (a, c["off"]), c["flag"]) for a, l in rooms.items() for c in l if c["flag"] != 255]
            return ([k for k, _ in once], [i for i, (_, flag) in enumerate(once) if flag in now["chests"]]) if once and not seed_info["other"] else None
        keys, on = seed_data.get("treasures"), now.get("opened")
        return (keys, on) if keys and on is not None and not seed_info["other"] and seed_info["stamp"] <= self.g.started else None

    def step(self, now):
        """one look at the game; returns how many seconds to wait"""
        global GAME_FOLDER
        if self.g is None:
            pid = live.find_process()
            if pid is None:
                self.tell("off", "The game is not running.")
                return 3
            if not GAME_FOLDER or not drawn:  # the running game tells where it is
                GAME_FOLDER = live.folder(pid) or GAME_FOLDER
                find_pictures()
                load_seed()
            elif new_seed():
                load_seed()
            self.g = live.Game(pid)
            self.known = live.known(self.g)
        d = live.snapshot(self.g, progress.runs[progress.tracked]["mode"] == "openworld")
        if d is None:
            t = live.opening(self.g)
            if self.playing or t is None:
                progress.leave()
                self.lose()
            if t is not None:  # a new game begins
                self.scenes += 1
                self.fresh = (t, now) if self.scenes > 1 else self.fresh
            opening = self.scenes > 1
            self.tell("start" if opening else "menu", "The opening of a new game. What you get here is listed as soon as you can walk." if opening else "Waiting for you to load a save." if self.known else ANOTHER)
            return 1
        sure = live.steady(self.before, d)
        if progress.looking:  # only watch whether another save gets loaded
            if sure and (not self.playing or self.jumped(d, now)):
                self.fresh = None if self.playing else self.fresh
                self.playing = progress.tracked
                progress.arrived()
            if self.playing and (sure or not self.jumped(d, now)):
                self.since = d["time"], now
            self.older, self.before = None, d
            self.tell("paused", "Nothing is tracked while you look at another playthrough.")
            return 1
        if sure and (not self.playing or progress.strange or self.jumped(d, now)):
            begun = (not self.playing or progress.strange) and self.begun(d, now)
            with progress.lock:
                changed = progress.recognize(sure, begun, open_world_seed())
                if changed or progress.d["mode"] == "openworld" and seed_info["other"]:
                    load_seed(take=progress.d["mode"] == "openworld")
            self.tables = self.before = self.older = None
            self.playing, self.fresh, self.since = progress.id, None, (d["time"], now)
            return 1
        if self.playing:
            if sure or not self.jumped(d, now):  # a save from another area is only certain with the next look: do not get used to its play time before
                self.since = d["time"], now
            if self.playing != progress.id:  # the player chose another playthrough
                self.playing, self.tables = progress.id, None
            at = live.table_addresses(self.g)
            if at and at != self.tables:
                read_tables(self.g, at)
                self.tables = at
            if sure:
                sure["checks"] += live.handed_over(self.older, self.before, d)
                progress.absorb(sure, seed_data["chests"] if seed_data.get("chestsByArea") else None, on_sale(sure), self.listed(sure))
            self.tell("on", "", {k: v for k, v in d.items() if k not in ("time", "opened", "foes")})
        self.older, self.before = self.before, d
        return 1

    def tell(self, state, message, data=None):
        if (state, message, data) != self.last:
            self.last = state, message, data
            live_now.update(state=state, message=message, known=self.known, data=data, rev=live_now["rev"] + 1)

    def run(self):
        while True:
            try:
                wait = self.step(time.time())
            except OSError as e:
                if self.g:
                    self.g.close()
                self.g = self.tables = None
                progress.leave()
                self.lose()
                self.tell("off", "Could not read the game: %s." % e)
                wait = 3
            except Exception as e:  # a mistake in the app: tracking goes on with the next look
                report.note(e, "follower")
                wait = 3
            time.sleep(wait)


def chests_at(number):
    """(id, treasures) of the area with this number, as they are in this seed; what files read by an older version of the app lack is as in the original"""
    a = progress.map_ids.get(number, "")
    first = {c["off"]: c for c in GAME["areas"].get(a, {}).get("chests", [])}
    return a, [{**first.get(c.get("off"), {}), **c} for c in (seed_data.get("chests") or {}).get(a, first.values())]


ANOTHER = "This is another version of the game than the one on Steam, so the app may not see your save."
follower = Follower()
watcher = watch.Watcher(GAME["items"], chests_at, GAME.get("acts"))


def keep_watching():
    """the quick look, next to the thorough one of the follower"""
    run = None
    while True:
        g, playing = follower.g, follower.playing
        if g is None or not playing or progress.looking or progress.strange:
            run = None
            time.sleep(.5)
            continue
        try:
            if run != playing:
                watcher.forget()
                run = playing
            watcher.look(g, progress, time.time())
        except (OSError, struct.error, ValueError):  # the game was closed, or is loading something
            watcher.forget()
        except Exception as e:
            report.note(e, "watcher")
            watcher.forget()
            time.sleep(3)
        time.sleep(.1)


asker, news = ask.Asker(GAME["items"]), threading.Condition()
recording = threading.Event()  # set while the player presses the buttons they want to use


def keep_listening():
    """what the player points at in the game, and the button to look it up. A button is held for a tenth of a second or so, so this looks often"""
    while True:
        g, want = follower.g, progress.settings
        if g is None or not follower.playing or want.get("lookButton") == "off" and not any(want.get(k) for k in ("lookKey", "followItem", "followFoe")):
            asker.forget()
            time.sleep(.5)
            continue
        try:
            new = asker.look(g, want, time.time())
        except (OSError, struct.error, ValueError):  # the game was closed, or is loading something
            asker.forget()
            new = False
        except Exception as e:
            report.note(e, "asker")
            asker.forget()
            new = False
            time.sleep(3)
        if new:
            with news:
                news.notify_all()
        time.sleep(.03)


def asked(after):
    """answers as soon as the player asked for something new, or after some time without anything"""
    with news:
        news.wait_for(lambda: asker.n != after, 20)
    return dict(asker.wish, n=asker.n)


def record_buttons():
    """the buttons the player presses next on the controller, as far as the running game sees them"""
    g = follower.g
    if g is None:
        return dict(game=False, buttons=[])
    asker.quiet = True
    recording.set()
    try:
        return dict(game=True, buttons=ask.record(g, stop=lambda: not recording.is_set()))
    except (OSError, struct.error, ValueError):
        return dict(game=False, buttons=[])
    finally:
        asker.quiet = False


def luck_now():
    g = follower.g
    try:
        return dict(watcher.ahead(g, 600), moves=progress.d["moves"], guesses=progress.d["guesses"]) if g and follower.playing else dict(on=False, guesses=progress.d["guesses"], moves=progress.d["moves"])
    except (OSError, struct.error):
        return dict(on=False, guesses=progress.d["guesses"], moves=progress.d["moves"])


def report_lines():
    """for a bug report, see report.py"""
    playing = {"openworld": "Open World Randomizer", "classic": "Another Randomizer", "vanilla": "Original Game"}.get(progress.d["mode"], "Not Chosen Yet")
    return report.lines(about.ABOUT["version"], (playing + " " + seed_info["version"]).strip(), seed_info["number"], follower.g is None or follower.known, drawn)


def game_folder():
    """where Steam installed the game, or ''"""
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as k:
            steam = winreg.QueryValueEx(k, "SteamPath")[0]
        with open(os.path.join(steam, "steamapps", "libraryfolders.vdf"), encoding="utf-8") as f:
            libs = [x.split('"')[3].replace("\\\\", "/") for x in f if x.strip().startswith('"path"')]
        for lib in libs:
            p = os.path.join(lib, "steamapps", "common", "FINAL FANTASY XII THE ZODIAC AGE")
            if os.path.isfile(os.path.join(p, "FFXII_TZA.vbf")):
                return p.replace("\\", "/")
    except (OSError, IndexError, ImportError):
        pass
    return ""


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False  # on Windows this would let two copies share one port
    windows = 0  # how many are open right now, see here.js
    until = 0    # without a window the app stays on until then
    SOON, LATER = 4, 90  # seconds: a window was closed (or loads itself again), a window is gone without a word
    gate = threading.Lock()

    def handle_error(self, request, client_address):
        e = sys.exc_info()[1]
        if not isinstance(e, ConnectionError):  # a page that was closed in the middle of an answer is no error
            report.note(e, "server")
            super().handle_error(request, client_address)

    def stay(self, seconds):
        self.until = max(self.until, time.monotonic() + seconds)

    def window(self, line):
        """a window is open for as long as its line is. The only thing it ever says is that it is being closed"""
        with self.gate:
            self.windows += 1
        said = False
        try:
            while line.recv(999):
                said = True
        except OSError:
            pass
        with self.gate:
            self.windows -= 1
            self.until = time.monotonic() + (self.SOON if said else self.LATER)

    def stop_when_unused(self, first=120, pause=.5):
        """ends the app together with its last window. The overlay in OBS does not count as one"""
        self.stay(first)
        while self.windows or time.monotonic() < self.until:
            time.sleep(pause)
        self.shutdown()


def change_run(do, run, name):
    """what the page can do with playthroughs"""
    with progress.lock:
        was = progress.id
        if do == "new":
            new = progress.make(mode=progress.d["mode"], seedFolder=progress.d["seedFolder"])
            if progress.session is None:
                progress.open(new)
            else:  # the save that is loaded right now is hardly meant
                progress.look(new)
                progress.next = new
        elif do == "look":
            progress.look(run)
        elif do == "track" and run == progress.id:
            progress.track()
        elif do == "belongs":  # the app had it wrong
            progress.open(run)
        elif do == "rename":
            progress.rename(run, name)
        elif do == "delete":
            progress.delete(run)
        elif do == "restore" and run == progress.id:  # what an earlier save took back
            progress.bring_back()
        elif do == "ok":
            if progress.undone:
                progress.undone["told"] = True
        else:
            raise ValueError("unknown change")
        if do != "rename":
            progress.notice = None
            progress.rev += 1
        if progress.id != was or do == "track":
            load_seed()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "FF12Companion"

    def log_message(self, *a):
        pass

    def send(self, code, body, kind="application/json; charset=utf-8", cache="no-store"):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; connect-src 'self' ws://127.0.0.1:%d ws://localhost:%d; img-src 'self' data:; style-src 'self' 'unsafe-inline'" % ((self.server.server_port,) * 2))
        self.end_headers()
        self.wfile.write(body)

    def local(self):
        """other web sites open in a browser must not be able to talk to the app"""
        return self.headers.get("Host", "") in ("127.0.0.1:%d" % self.server.server_port, "localhost:%d" % self.server.server_port)

    def here(self):
        """a window opens its line to the app (a WebSocket, as the browser keeps those open in a minimized window too)"""
        key = self.headers.get("Sec-WebSocket-Key")
        if not key or self.headers.get("Origin") != "http://" + self.headers["Host"]:
            return self.send(403, dict(error="local only"))
        self.send_response(101)
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode())
        self.end_headers()
        self.close_connection = True
        self.server.window(self.connection)

    def do_GET(self):
        if not self.local():
            return self.send(403, dict(error="local only"))
        path = urlsplit(self.path).path
        if path == "/data/game.json":
            return self.send(200, GAME_BYTES)
        if path == "/data/shapes.json":
            with open(os.path.join(HERE, "data", "shapes.json"), "rb") as f:
                return self.send(200, f.read())
        if path == "/data/seed.json":
            return self.send(200, dict(seed_data, info=seed_info))
        if path == "/api/here":
            return self.here()
        if path == "/api/still":
            self.server.stay(self.server.LATER)
            return self.send(200, {})
        if path == "/api/version":
            return self.send(200, dict(about.ABOUT, build=BUILD))
        if path == "/api/report":
            return self.send(200, dict(lines=report_lines()))
        if path == "/api/state":
            with progress.lock:
                d = {k: v for k, v in progress.d.items() if k not in progress.QUIET}
                return self.send(200, dict(progress=d, run=progress.id, tracked=progress.tracked, soon=bool(progress.next) and progress.next == progress.id, runs=progress.overview(), notice=progress.notice, lost=progress.lost(), progressRev=progress.rev, live=live_now, seed=seed_info, gameFolder=GAME_FOLDER, pictures=drawn, problem=progress.problem))
        if path == "/api/log":
            with progress.lock:
                return self.send(200, {k: progress.d[k] for k in ("log", "casts", "totals", "stay", "when", "clock")})
        if path == "/api/record":
            if urlsplit(self.path).query == "stop":
                recording.clear()
                return self.send(200, {})
            return self.send(200, record_buttons())
        if path == "/api/asked":
            after = urlsplit(self.path).query.partition("after=")[2]
            return self.send(200, asked(int(after) if after.isdigit() else -1))  # a page that has just opened learns the number at once
        if path == "/api/luck":
            return self.send(200, luck_now())
        if path == "/":
            path = "/index.html"
        if path == "/overlay":
            path = "/overlay.html"
        full = os.path.normpath(os.path.join(WEB, path.lstrip("/")))
        if re.fullmatch(r"/img/\w+\.png", path) and os.path.isfile(os.path.join(PICTURES, path[5:])):
            full = os.path.join(PICTURES, path[5:])
        elif not full.startswith(WEB + os.sep) or not os.path.isfile(full):
            return self.send(404, dict(error="not found"))
        with open(full, "rb") as f:
            body = f.read()
        self.server.stay(10)  # a page is being loaded, its line comes in a moment
        if full.endswith("index.html"):
            body = body.replace(b"%TOKEN%", TOKEN.encode())
        self.send(200, body, TYPES.get(os.path.splitext(full)[1], "application/octet-stream"), "max-age=86400" if full.endswith(".png") else "no-store")

    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(size) if 0 <= size <= 4_000_000 else b""
        if not self.local() or self.headers.get("X-Token") != TOKEN:
            return self.send(403, dict(error="local only"))
        try:
            msg = json.loads(body or b"{}")
            if self.path == "/api/patch":
                progress.patch(msg["changes"])
                if any(c[1] in ("seedFolder", "mode") for c in msg["changes"]):
                    load_seed()
            elif self.path == "/api/run":
                change_run(msg["do"], str(msg.get("id", "")), msg.get("name", ""))
            elif self.path == "/api/update":
                return self.send(200, about.look())
            elif self.path == "/api/quit":
                threading.Thread(target=self.server.shutdown, daemon=True).start()
            else:
                return self.send(404, dict(error="not found"))
        except (KeyError, IndexError, TypeError, ValueError) as e:
            return self.send(400, dict(error=str(e)))
        self.send(200, dict(ok=True, rev=progress.rev))


def open_window(url):
    """a plain app window without tabs (any Chromium browser can do it); falls back to a tab in the normal browser"""
    for exe in ("Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe", "BraveSoftware/Brave-Browser/Application/brave.exe", "Vivaldi/Application/vivaldi.exe"):
        for base in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
            p = os.path.join(os.environ.get(base, ""), *exe.split("/"))
            if os.path.isfile(p):
                subprocess.Popen([p, "--app=" + url, "--window-size=1500,920"])
                return
    webbrowser.open(url)


def retire(url):
    """asks an app that was started before an update to stop; True when the port is about to be free"""
    ask = lambda path, **k: urllib.request.build_opener(urllib.request.ProxyHandler({})).open(urllib.request.Request(url + path, **k), timeout=3).read()
    try:
        if json.loads(ask("api/version"))["build"] == BUILD:
            return False
        token = re.search(rb"[0-9a-f]{32}", ask("")).group().decode()
        ask("api/quit", data=b"{}", headers={"X-Token": token})
        return True
    except (OSError, ValueError, KeyError, AttributeError):
        return False


def listen(url):
    try:
        return Server(("127.0.0.1", PORT), Handler)
    except OSError:
        if retire(url):
            for _ in range(50):
                time.sleep(.1)
                try:
                    srv = Server(("127.0.0.1", PORT), Handler)
                except OSError:
                    continue
                time.sleep(.5)  # it may still be saving
                return srv
    return None


def main():
    global GAME_FOLDER, progress
    url = "http://127.0.0.1:%d/" % PORT
    show = "--no-window" not in sys.argv
    srv = listen(url)
    if not srv:
        if show:  # already running: just show it again
            open_window(url)
        return
    progress = progress or Progress(HOME, GAME)
    GAME_FOLDER = game_folder()
    find_pictures()
    load_seed()
    for job in (follower.run, keep_watching, keep_listening):
        threading.Thread(target=job, daemon=True).start()
    if show:
        open_window(url)
        threading.Thread(target=srv.stop_when_unused, daemon=True).start()
    print("FF12 Ivalice Item Tracker is running at " + url, flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    if not progress.looking:
        progress.save()  # the play time since the last find
    srv.server_close()


if __name__ == "__main__":
    main()
