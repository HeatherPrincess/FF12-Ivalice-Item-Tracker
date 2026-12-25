# FF12 Ivalice Item Tracker

A map, checklist and item guide for **Final Fantasy XII: The Zodiac Age** that fills itself in while you play. Made for Bartz24's **Open World Randomizer**. It also works with other randomizers and with the original game.

![The map with the treasures and enemies of an area, and the page of the place you are in](docs/map.png)

## What It Does

- **Follows your game.** Items, treasures, bosses, quests, merchants and Moogle Hints are ticked off by themselves. Die or load an older save, and the tracker goes back with you.
- **Tells you where you can go.** It knows the rules of the Open World Randomizer: what your key items open, what is still missing, and the way there, step by step.
- **Shows every item with its real stats**, as they are in your seed, with who can use it and which license it needs.
- **Never spoils by itself.** What you have not found stays hidden until you ask for it.
- **Has a stream overlay** for OBS with your objective, latest finds, treasures and the goods of the shop you are in.

It only reads the running game. It never changes the game, its files or your saves.

## Download

You need Windows and the Steam version of the game. Nothing else has to be installed: the parts of Python the app needs are already in the folder.

1. Download the zip under [Releases](../../releases/latest).
2. Extract the whole zip into a folder of its own, for example in your Documents. Do not put it into the game's folder.
3. Double-click **FF12 Ivalice Item Tracker.exe**. Start the game before or after, in any order.

Windows may say "Windows protected your PC", because the app is not signed. Click **More info**, then **Run anyway**.

At the first start the app makes its icons, portraits and item descriptions from your own copy of the game. That takes a few seconds and happens once.

**Update:** close the app and extract the new zip over the old folder. Do not delete the old folder: your progress is in its folder `my-progress`, which is not part of the zip, so it stays. Options > About has a button that checks for a new version, and Options > Patch Notes says what is new.

**Remove:** delete the folder.

## A Look Inside

**[The guide](GUIDE.md)** shows every tab with a picture. It takes two minutes to read.

### The Overlay on Stream

![The stream overlay in the game, right after opening a treasure](docs/overlay.webp)

Open a treasure, and the overlay knows it at once:

![Latest Finds and Treasures Left before and after opening a treasure](docs/overlay-update.png)

### Items: Real Stats, and Who Can Use Them

![The table of weapons](docs/items.png)

### Enemies: Stats, Weaknesses and What They Carry

![The page of an enemy](docs/enemies.png)

### Numbers: What Your Party Has Done

![The statistics of a playthrough](docs/numbers.webp)

## Good to Know

- The rules follow the Open World Randomizer 0.8.2.69. With 0.8.1.10 some places open in another way than the app says.
- Everything runs on your own PC. The app only goes online when you check for updates or click a link.
- Found a mistake? Go to **Options > Report** in the app, or open an [Issue](../../issues/new/choose). Say what you did and what the app showed. A screenshot helps.
- The app is in English.

## For Developers

The app is a small local web server in plain Python without any packages, with a web page as its window. With Python 3 you can start it from the source with `Start FF12 Ivalice Item Tracker.cmd` or `python app/server.py`.

- `app/`: the app itself, `app/web/` its pages, `app/data/` what it knows about the game
- `tests/test_app.py`: the checks
- `tools/pack.py`: makes the zip for a release; the rest of `tools/` built the data

## Credits

Made by **Heather_Princess**. The rules and rewards come from [Bartz24's Randomizer](https://github.com/Bartz24/FFModdingWPF) (MIT License), the large item pictures from [High Quality Preview Icons](https://www.nexusmods.com/finalfantasy12/mods/312) by Filiperamos96, and the game's scripts were read with ffgriever's [FF12 VM Script Decompiler and Compiler](https://www.nexusmods.com/finalfantasy12/mods/124). See [CREDITS.md](CREDITS.md).

This is a fan project. It is not made or supported by Square Enix. Final Fantasy XII: The Zodiac Age belongs to Square Enix.
