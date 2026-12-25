"""Reading decompiled area scripts line by line, with the conditions around each line.

Many scripts are shared by several areas and ask nowmap() which one they run in; what belongs to another area is left out."""
import re

ACTOR = re.compile(r"\nactor ([^\n(]+)\((\d+)\)[^\n]*\n(.*?)(?=\nactor |\Z)", re.S)
NUM = r"-?\d+(?:\.\d+)?(?:e[-+]?\d+)?"
CASE = re.compile(r"case (0x[0-9a-f]+|\d+):|(default):")


def lines(body, mid):
    """(line, function, [conditions around it]) for every line of an actor that can run in the area with that number"""
    stack, last, func = [], "", ""  # stack: [condition, the labels of a switch we are under, all labels so far, was the last line a label]
    for raw in body.split("\n"):
        t = raw.strip()
        if not t or t.startswith("//"):
            continue
        if t == "{":
            stack.append([last, set(), set(), False])
            continue
        if t.startswith("}"):
            if stack:
                stack.pop()
            continue
        if stack:
            c = CASE.match(t)
            if c:
                top = stack[-1]
                if not top[3]:
                    top[1] = set()
                n = int(c[1], 0) if c[1] else None
                top[1].add(n)
                top[2].add(n)
                top[3] = True
                continue
            stack[-1][3] = False
        if t.startswith(("function", "fn_")):
            func = re.split(r"[ (]", t)[1]
        last = t
        if all(here(s, mid) for s in stack):
            yield t, func, [s[0] + (" %s" % sorted(map(str, s[1])) if s[1] else "") for s in stack]


def here(s, mid):
    """can this block run in the area?"""
    if "nowmap()" not in s[0]:
        return True
    if s[0].startswith("switch"):
        return mid in s[1] or None in s[1] and mid not in s[2]
    m = re.search(r"nowmap\(\) (==|!=) (0x[0-9a-f]+|\d+)", s[0])
    return not m or (int(m[2], 0) == mid) == (m[1] == "==") or "||" in s[0]


def actors(src):
    return [(m[1], int(m[2]), m[3]) for m in ACTOR.finditer(src or "")]


def numbers(src):
    """the lists of numbers a script defines"""
    return {m[1]: [float(x) for x in re.findall(NUM, m[2])] for m in re.finditer(r"float\s+(\w+)\[\d+\] = \{([^}]*)\}", src)}


def spots(src, mid, wanted, inside=lambda x, z: True):
    """where the actors stand whose script mentions what is wanted (a pattern): [(x, z)]"""
    lists, out = numbers(src), []
    for name, _, body in actors(src):
        if not re.search(wanted, body):
            continue
        for t, _, _ in lines(body, mid):
            for m in re.finditer(r"\b(?:setrect_25|setpos2?)\(([^,]+), ([^,]+), ([^,)]+)", t):
                at = []
                for x in (m[1], m[3]):
                    q = re.fullmatch(r"\s*(\w+)\[(\d+)\]\s*", x)
                    try:
                        at.append(lists[q[1]][int(q[2])] if q else float(x))
                    except (KeyError, IndexError, ValueError):
                        break
                if len(at) == 2 and any(at) and inside(*at) and all(abs(at[0] - x) + abs(at[1] - z) > 2 for x, z in out):
                    out.append((round(at[0], 1), round(at[1], 1)))
    return out
