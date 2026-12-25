import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app"))
from vbf import VBF
v = VBF(sys.argv[1])
with open(sys.argv[2], "w", encoding="utf-8") as o:
    for n, (b, s, off) in sorted(v.files.items()):
        o.write("%d\t%s\n" % (s, n))
print(v.count, "files")
