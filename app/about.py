"""Which version this is, and whether GitHub has a newer one. It only asks when the player wants it to, and sends nothing about them.
app/about.json holds the version, who made the app (by), the page on GitHub as "name/repository" (page), what is new in each version, the newest first, sorted by topic (notes),
and the address of a form for bug reports (form), if there is one, with {topic} and {info} where these belong."""
import json, os, re, urllib.error, urllib.request

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "about.json"), encoding="utf-8") as f:
    ABOUT = json.load(f)
if not re.fullmatch(r"[\w.-]+/[\w.-]+", ABOUT.get("page", "")):
    ABOUT["page"] = ""


def number(text):
    """'v1.10-beta' -> (1, 10)"""
    m = re.search(r"\d+(?:\.\d+)*", text or "")
    n = [int(x) for x in m[0].split(".")] if m else []
    while n and n[-1] == 0:
        n.pop()
    return tuple(n)


def fetch(url):
    ask = urllib.request.Request(url, headers={"User-Agent": "game-companion", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(ask, timeout=10) as r:
        return json.loads(r.read(2_000_000))


def look():
    """-> latest: the newest version there is, newer: is it newer than this one, url: its page; or error"""
    page = ABOUT["page"]
    if not page:
        return dict(error="The app has no page on GitHub yet.")
    try:
        new = fetch("https://api.github.com/repos/%s/releases/latest" % page)
    except urllib.error.HTTPError as e:
        return dict(error="There is no release on GitHub yet." if e.code == 404 else "GitHub did not answer (%d). Try again later." % e.code)
    except (OSError, ValueError):
        return dict(error="GitHub could not be reached. Is this PC online?")
    tag, url = str(new.get("tag_name", "")), str(new.get("html_url", ""))
    if not number(tag):
        return dict(error="The newest release on GitHub has no version number.")
    home = "https://github.com/%s/releases" % page
    return dict(latest=re.sub(r"^v(?=\d)", "", tag)[:40], newer=number(tag) > number(ABOUT["version"]), url=url if url.startswith(home) else home)
