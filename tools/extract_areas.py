"""Pull every area script out of the game archive and decompile it with ffgriever's ff12-script tools.
Usage: extract_areas.py <vbf or folder of .ebp files> <decompiler folder> <output folder>.
Reads the game, writes only to <output folder>."""
import sys, os, subprocess
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app"))
from vbf import VBF

vbf, tool, out = sys.argv[1:4]
if os.path.isdir(vbf):  # the Randomizer's own copies of the area scripts
    class V:
        files = {}
        def read(self, n):
            with open(self.files[n], "rb") as f:
                return f.read()
    v = V()
    for r, _d, fs in os.walk(vbf):
        for f in fs:
            v.files["ps2data/plan_master/us/plan_map/" + f] = os.path.join(r, f)
else:
    v = VBF(vbf)
names = sorted(n for n in v.files if n.startswith("ps2data/plan_master/us/plan_map/") and n.endswith(".ebp"))
os.makedirs(out, exist_ok=True)
jobs = []
for n in names:
    area = os.path.basename(n)[:-4]
    d = os.path.join(out, area)
    if os.path.exists(os.path.join(d, "s.c")):
        continue
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, area + ".ebp")
    with open(p, "wb") as f:
        f.write(v.read(n))
    jobs.append((area, d, p))


def run(args, cwd):
    return subprocess.run(args, cwd=cwd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=300).returncode


def work(j):
    area, d, p = j
    b, e = os.path.join(tool, "bin"), os.path.join(tool, "ext")
    run([os.path.join(b, "ff12-ebpunpack.exe"), p], d)
    u = p + "_unc"
    run([os.path.join(b, "ff12-script.exe"), "-vd=" + os.path.join(e, "variables.txt"), "-fd=" + os.path.join(e, "functions.txt"),
         "-dc", os.path.join(u, "section_000.bin"), os.path.join(d, "s.c")], d)
    t = os.path.join(u, "section_002.bin")
    if os.path.exists(t):
        run([os.path.join(b, "ff12-text.exe"), "-u", t, os.path.join(d, "text.txt")], d)
    return area, os.path.exists(os.path.join(d, "s.c"))


with ThreadPoolExecutor(max_workers=max(2, (os.cpu_count() or 4) - 2)) as ex:
    res = list(ex.map(work, jobs))
bad = [a for a, ok in res if not ok]
print(len(names), "areas,", len(res), "processed, failed:", bad)
for n in v.files:
    if n.startswith("ps2data/plan_master/in/plan_map/") and n.endswith((".ard", ".nmb")):
        os.makedirs(os.path.join(out, "_ard"), exist_ok=True)
        with open(os.path.join(out, "_ard", os.path.basename(n)), "wb") as f:
            f.write(v.read(n))
