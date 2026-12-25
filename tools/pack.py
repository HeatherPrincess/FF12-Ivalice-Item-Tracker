"""Packs the app the way players get it: python tools/pack.py [folder for the zip]

The zip holds one folder with the program to double-click, a short text and the app itself, together with a small Python of its own, so that
nothing else has to be installed. It is made on Windows from the Python this script runs with; the starter is compiled with the C# compiler of Windows.
Left out: the player's progress, the tests, the tools, and everything that comes from the game itself. The app makes its pictures and texts
from the player's own game (app/pictures.py)."""
import importlib.util, json, marshal, os, re, shutil, subprocess, sys, tempfile, zipfile

HOME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = "FF12 Ivalice Item Tracker"
sys.path.insert(0, os.path.join(HOME, "app"))
import icon, pictures

CSC = os.path.join(os.environ["WINDIR"], "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe")
PROGRAMS = ("pythonw.exe", "python3.dll", "python%d%d.dll" % sys.version_info[:2], "vcruntime140.dll", "vcruntime140_1.dll")
PARTS = ("_ctypes.pyd", "libffi-8.dll", "_socket.pyd", "select.pyd", "_ssl.pyd", "_hashlib.pyd", "libssl-3.dll", "libcrypto-3.dll", "_queue.pyd", "unicodedata.pyd")
SPARE = {"site-packages", "test", "idlelib", "tkinter", "turtledemo", "ensurepip", "venv", "pydoc_data", "unittest", "curses", "_pyrepl", "sqlite3", "dbm", "xmlrpc", "wsgiref", "asyncio",
         "multiprocessing", "__pycache__", "__phello__", "turtle.py", "antigravity.py", "this.py", "pdb.py", "pydoc.py", "doctest.py", "idlelib"}


def library(path):
    """Python's own modules, compiled, in one file. The names in them do not tell where they were on this computer"""
    lib = os.path.dirname(os.__file__)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for folder, inside, names in os.walk(lib):
            inside[:] = sorted(d for d in inside if d not in SPARE)
            for n in sorted(names):
                if n.endswith(".py") and not (folder == lib and n in SPARE):
                    full = os.path.join(folder, n)
                    short = os.path.relpath(full, lib).replace(os.sep, "/")
                    with open(full, "rb") as f:
                        code = compile(f.read(), short, "exec", dont_inherit=True, optimize=0)
                    z.writestr(short + "c", importlib.util.MAGIC_NUMBER + bytes(12) + marshal.dumps(code))


def runtime(to):
    os.makedirs(to)
    for n in PROGRAMS:
        shutil.copy(os.path.join(sys.base_prefix, n), to)
    for n in PARTS:
        shutil.copy(os.path.join(sys.base_prefix, "DLLs", n), to)
    shutil.copy(os.path.join(sys.base_prefix, "LICENSE.txt"), os.path.join(to, "LICENSE.txt"))
    short = "python%d%d" % sys.version_info[:2]
    library(os.path.join(to, short + ".zip"))
    with open(os.path.join(to, short + "._pth"), "w") as f:  # only what is in this folder counts, whatever else is installed
        f.write("%s.zip\n.\n" % short)


def starter(to, about, work):
    numbers = (re.findall(r"\d+", about["version"]) + ["0"] * 4)[:4]
    with open(os.path.join(work, "about.cs"), "w", encoding="utf-8-sig") as f:
        f.write("using System.Reflection;\n" + "".join('[assembly: %s("%s")]\n' % x for x in (
            ("AssemblyTitle", NAME), ("AssemblyProduct", NAME), ("AssemblyCompany", about["by"]), ("AssemblyCopyright", about["by"]), ("AssemblyVersion", ".".join(numbers)), ("AssemblyFileVersion", ".".join(numbers)))))
    with open(os.path.join(work, "star.ico"), "wb") as f:
        f.write(icon.ico())
    subprocess.run([CSC, "/nologo", "/target:winexe", "/optimize+", "/platform:x64", "/win32icon:star.ico", "/reference:System.Windows.Forms.dll", "/out:" + to, "about.cs", os.path.join(HOME, "tools", "launcher.cs")], cwd=work, check=True)


def app(to):
    """the app's own files; nothing that was made from the game may be among them"""
    for folder, inside, names in os.walk(os.path.join(HOME, "app")):
        inside[:] = sorted(d for d in inside if d not in ("__pycache__", "python"))
        for n in sorted(names):
            if n.startswith("_") or os.path.basename(folder) == "img" and n[:-4] in pictures.NAMES:
                continue
            full = os.path.join(folder, n)
            goal = os.path.join(to, os.path.relpath(full, HOME))
            os.makedirs(os.path.dirname(goal), exist_ok=True)
            shutil.copyfile(full, goal)
    with open(os.path.join(to, "app", "data", "game.json"), encoding="utf-8") as f:
        assert not any("help" in i for i in json.load(f)["items"].values()), "texts of the game are in app/data/game.json"


def read_me(to, about):
    with open(os.path.join(HOME, "tools", "Read Me.txt"), encoding="utf-8") as f:
        text = f.read().replace("{version}", about["version"]).replace("{page}", "https://github.com/" + about["page"] if about["page"] else "the page of this app on GitHub")
    with open(to, "w", encoding="utf-8-sig", newline="\r\n") as f:
        f.write(text)


def pack(to):
    with open(os.path.join(HOME, "app", "about.json"), encoding="utf-8") as f:
        about = json.load(f)
    os.makedirs(to, exist_ok=True)
    with tempfile.TemporaryDirectory() as work:
        top = os.path.join(work, NAME)
        app(top)
        runtime(os.path.join(top, "app", "python"))
        starter(os.path.join(top, NAME + ".exe"), about, work)
        read_me(os.path.join(top, "Read Me.txt"), about)
        for n in ("LICENSE", "CREDITS.md"):
            shutil.copyfile(os.path.join(HOME, n), os.path.join(top, n if "." in n else n + ".txt"))
        path = os.path.join(to, "%s %s.zip" % (NAME, about["version"]))
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
            for folder, inside, names in os.walk(top):
                inside.sort()
                for n in sorted(names):
                    z.write(os.path.join(folder, n), os.path.relpath(os.path.join(folder, n), work))
    return path


if __name__ == "__main__":
    made = pack(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HOME, "release"))
    print(made, "%.1f MB" % (os.path.getsize(made) / 1e6))
