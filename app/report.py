"""What helps to find a bug: a few lines about the app, the game and what went wrong. Nothing of it is sent anywhere.
The page shows the lines, and the player decides whether anybody gets them. Folders are left out, because they may hold a name."""
import os, re, threading, traceback

HERE = os.path.dirname(os.path.abspath(__file__))
troubles, gate = {}, threading.Lock()  # what went wrong since the app was started: how often


def clean(text):
    """without the folders in it, on one line"""
    text = re.sub(r"""(?:[A-Za-z]:[\\/]|\\\\)[^"'<>|\n]*[\\/]""", "", str(text))
    return re.sub(r"\s+", " ", text).strip()[:300]


def note(error, at=""):
    """an error the app got over"""
    own = [f for f in traceback.extract_tb(error.__traceback__) if os.path.dirname(os.path.abspath(f.filename)) == HERE]
    text = clean("%s: %s" % (type(error).__name__, error)) + "".join(", %s %d" % (os.path.basename(f.filename), f.lineno) for f in own[-3:]) + (", " + at if at else "")
    with gate:
        if text in troubles or len(troubles) < 8:
            troubles[text] = troubles.get(text, 0) + 1


def lines(version, playing, number, known, pictures):
    """short: only what one needs to see the same thing, and what went wrong"""
    out = ["Tracker: " + version, "Game: " + playing] + (["Seed: " + number] if number else [])
    if not known:
        out.append("Game Version: Not the One from Steam")
    if not pictures:
        out.append("Pictures: Not Made")
    with gate:
        return out + ["Error: %s%s" % (t, " (%d Times)" % n if n > 1 else "") for t, n in list(troubles.items())[-3:]]
