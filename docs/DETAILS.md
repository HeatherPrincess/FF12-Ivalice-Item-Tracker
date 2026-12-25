# Every Detail

This is the long version, for looking things up. The short one is [the guide](../GUIDE.md).

The app ends a few seconds after you close its window, and nothing keeps running in the background. You can minimize it while you play. Start the game before or after, in any order. While you play, the app reads your items, location, treasures, finished quests, beaten bosses and the shop you have open from the running game. It only reads: it never changes the game or your saves.

**The pictures** (icons, portraits, the world map's paper) and the descriptions of items are made from your own copy of the game at the first start and kept in `my-progress/pictures`. The app finds a game installed with Steam by itself. If it does not, a line at the bottom says so: start the game once while the app is open, and they appear.

## Playthroughs

Every playthrough has its own checklist, hints, notes and seed. The app picks the right one by itself:

- A new game always gets a new playthrough, as soon as the opening scene is over.
- When you load a save, the app compares it with what it knows: rewards, beaten bosses, magicks, technicks, key items and play time. If nothing fits, the save gets a playthrough of its own.
- When you are defeated, or load an earlier save for another reason, what you found after that save is taken off your lists again: items, rewards, bosses and treasures. The app goes by the play time in the save, so it works with auto saves too. What you have learned stays: places, merchants, hints, and what was inside. The panel on the right lists everything that was lost: each item with how many of it, treasures, bosses and gil. What you find again leaves that list. **No, put it back** undoes it.
- When it changes the playthrough, the panel on the right says so. If it was wrong, one click there puts it right, and what the save had added moves along.

Options > Playthroughs has a list of all seeds and saves, and the place to name and delete them or start a new one. A playthrough keeps a copy of its seed, so you can look at an old one after making a new seed.

Choosing another playthrough there only lets you look at it. Tracking stops, a red note says so, and neither playthrough changes, not even by hand. It goes on when you go back to the one you were playing, or when you answer "Continue Tracking Under This Seed?" with yes twice. Then the game counts for the playthrough you chose, and the other one stays as you left it. A new, empty playthrough takes over by itself with the next save or new game. The stream overlay keeps showing the one you play. After a restart the app shows that one too.

**Hours played** are the time you really spent. A save only knows the time up to where it was made, so after a Game Over, or when you load an older save, its clock goes back. The app keeps counting, and adds what a save has more if you played while the app was closed. What you lost while it was closed cannot be known. The time in your save stands next to it wherever the two differ. "Show the Hours Played" hides the play time if you would rather not see it.

## Map

**Map Settings** at the bottom left folds out everything that can be shown on the map: Item Checks (people, quests and Hunts that can give you something), Merchants, Treasures, Enemies, Crystals, Strahl Anchors, Closed and Hidden Ways, Other People. Follow Me and the two loot windows are there as well. Your choice is remembered.

The areas of a region and the lines between them stand exactly where the game's own map has them. Dashed lines lead from one region to the next, around the areas on their way, and a sign at each end says where to. "From" instead of "To" means that you can only come out there. Point at a line to light it up, or click it to go to its other end. Choose a region or an area to light up all of its lines. Places that no line leads to, like Bahamut, say below their name how to get there. Places the game has no map for stand next to their region or below it. Marks that lie close together move apart while you are zoomed out; the closer you zoom in, the closer they come to their real spot. A dark line shows where an area has two parts without a way between them on the map. A treasure or an enemy on a soft gray spot stands in a room that the game's own map does not show. Names that would run into each other slide a few pixels apart, and only hide if that is not enough.

**Follow Me** moves the map along when you enter another place. How close it is stays your choice.

**How to Get Here** is on the page of every place, reward, boss and treasure area. It counts from where you are and lists each way that is open: on foot, with an orange crystal, with the Strahl or with a skyferry, step by step. If nothing is open yet, it says what would open a way, the one with the fewest missing things first. Every way has its own button "Show This Way on the Map" above its first step, so you can take another one if the first does not suit you. The app draws it as a line, and the bar at the top right names the next step until you are there or close it. Click the bar to get back to the page where you chose the way. If you are already there, the page says so and sends you to "Show on Map", which zooms in on the spot.

**Back and forward**: the two arrows at the top right of the details page, the side buttons of your mouse, or Alt and the arrow keys go through the pages you had open, like in a browser. The tab you were on comes back too.

The map also shows what the game's own map leaves out: blue Save Crystals, Orange Crystals you can Teleport between, named as in the menu of the game (each trip costs one Teleport Stone; a dark heart means that you have not touched it yet), anchors of the Strahl, hidden ways you have to use something for, and ways that are blocked, with what opens them. The red sign stands right at the exit or the spot that is closed, also where a gate or a wall is in the middle of an area.

**Shiny spots on the ground** are not treasures to the game, but they give items. The ones that give something once are counted under Progress > Treasures.

## Progress

**Progress** answers "where can I go next?" without giving away where an item is. On the left:

- **What to Do Now**: how far you are in percent, the goal of the run, then what your key items open up, quests you have begun, hunts, places you have not been to, new quests and espers. Only things you can do right now are listed.
- **Your Key Items**: what each one you have is good for.
- **Places**: where you can go, and which key items the others need.
- **Treasures**: every treasure that can be opened once, area by area. A chest is still closed, a check is opened, and a dashed chest cannot be reached yet. The area you are in comes first. What is inside stays hidden.
- **Bazaar**: all goods of the Bazaar with the loot they need ("Drab Wool 1/2") and the price. What you get stays a "?" until you have bought it. See below.
- **Party Members**: the six places where someone joins you, each with the Character who is there in the original game, what to do and which key items it takes. A randomizer may have put someone else there: who it is appears as soon as they are in your party, never before.
- **Main Path, Quests, Hunts, Clan, Espers, Hunt Club, Collections, Trials**: every check there is, step by step, with the place and the key items a step still needs ("Needs Sluice Gate Key").

"or another way" means that other key items open it too; click the line to see all ways. In the original game and older randomizers the story opens the places, so the lists show the steps without saying what is within reach.

Treasures tick themselves off. With a seed of a newer Open World Randomizer the app reads the list the Randomizer keeps in the running game for its own treasure display. That list covers every area, so treasures you opened while the app was closed count too, and it follows the save you load. In the original game and older randomizers the app reads the game's own marks. If the game cannot tell, click a chest and use "Mark as opened"; what you mark by hand stays.

A treasure's page says how likely the item and the gil are, once you open it or ask for the contents. Weapons, armor and accessories come with their stats and with who can use them, like the goods of a shop. **Show treasure contents of places I have visited** works like the shops do: as soon as you have been to an area, you see what is in all of its treasures. **Show all treasure contents on the map** shows every treasure's contents, next to the chests when you zoom in and on the pages of treasures and areas. Both give away key items as well, so they ask once more, and they count for this playthrough only. The stats of what you see in a treasure are known everywhere in the app.

The small window at the top left of the map shows the last five things you found with their stats, how much gil you have and what you gained last (selling does not count). Click an item for its page, or the top bar to fold the window and to open it again. "Show the latest loot on the map" in Options takes it away.

**Treasure Loot**, the window below it, lists what is in the treasures of the area you are in, without the ones you opened: key items first, then gear with its stats, gil last. What only a wearer of the Diamond Armlet gets is marked "Armlet" and is only listed if it is another item, not for more gil. Click one to see it on the map. It needs one of the two checkboxes for treasure contents; until then it only says how many are left. "Show the treasure loot of where I am on the map" in Options takes it away.

The Great Crystal has a map of its own at the bottom left, below Giruvegan. The game has none, so this one is drawn from the doors in the game's scripts: rooms by level, with gates in red, gate stones as red hexagons and waystones as blue ones. A room's page lists its ways out by direction, and which stone opens a gate.

The chests are also on the map, on the page of each area and region ("4 of 7 left"), and in the box that appears when you point at a place on the map. The treasures in the Trials have no map, so they are counted in steps of ten stages. Urns are rewards and are listed with the other checks.

"I Found This" and "Show Where It Is" ask once more before they do anything for a key item, and "No" is where the button was, so a double click reveals nothing.

### Bazaar

The Bazaar makes goods out of loot you sold. The list puts what you can get right now first, then what you have some loot for. Loot counts whether it is in your bag or sold already.

With a randomizer, what a recipe gives stays hidden until you have bought it. "Show What It Is" on its page reveals one, and "Show What the Recipes Give Before I Buy Them" above the list reveals all of them.

For missing loot each line names enemies you have met and merchants you have talked to who have it, with their chances. The same loot is marked under **Enemies** (with a filter "Needed for the Bazaar"), under **Shops**, and in **What to Do Now** when somebody near you has it. "Put it on your list" on the page of a ware limits the marks to what you really want. Options can switch the marks off.

## Items

**Where It Is** on an item's page lists the places you know already: the treasure or enemy you got it from, merchants you have met who sell it, with the price, and treasures you may look into. A treasure you opened that held something else says "Gave Something Else".

"Show Every Other Place" below it goes through everything else that hands out items: quests and hunts, treasures (also what they only hold for a wearer of the Diamond Armlet), merchants, enemies, the bazaar, the Trials, what each party member brings along, and what the game's scenes and minigames give, such as fishing or the foot races. If nothing is listed and all files of your seed could be read, the page says that the item is nowhere in this seed. For a seed made with the Open World Randomizer 0.8.2.69 this was compared with the Randomizer's own list: none of its 770 items was without a place.

**Items** lists everything there is, with what you have not found in gray. An item counts as found once you had it or saw it in a merchant's list; "Seen" marks the ones you only saw. Stats and passives of gear you have not found stay hidden in a randomized game. A checkbox above the list shows them all after asking once more, and a button on an item's page shows them for that one. Every checkbox that gives away something you have not seen yet asks first.

Weapons, armor and accessories are shown as a table: every stat, element and status effect has its own column, in the colors and with the small icons of the game. Click a column title to sort by it; click again to turn the order around, and a third time for the game's own order. In a small window some columns move together. An item's page always has the same rows, also when there is nothing in them. The (?) next to the price explains what they mean. It also names the license, with the jobs as letters like in the game's shops, and every license if there are several. Unarmed is in the list too, because a randomizer can change it like any weapon.

The **License** column shows who can use an item, read from the running game: all six Characters stand in one line, always in the same order. A green ring means they can use it now, a lit up face can still learn it, and a greyed out one cannot, or has not joined your party yet, so nobody's board is given away early. Point at a face for the license and its LP, or click "License" to bring what you can use to the top. The item's page has the same line in big. The faces are also next to the goods of a merchant, and the filter above the list finds characters and jobs too. If a randomizer renames the jobs (for example WHM-BWR (A)), the app uses the new names.

**Magicks, Items, Technicks and Loot** are tables as well, with the same way of sorting:

- **Magicks** stand in the order of the game's own menu, so Fire, Fira and Firaga are together. The columns are who can use it, MP, Potency, Element, Effect, the chance that it works, Range, and the price. Click "Element" to line up everything that does Fire, the weakest first.
- **Items** have the same columns and are grouped into Healing, Status Effects, Attacks and Other. A Mote that casts a spell shows what that spell does.
- **Technicks** have the same columns without MP and say in a few words what they do. The full text of the game appears when you point at the line, and it is on their page.
- **Loot** shows what it sells for, how many goods in the Bazaar need it, how many you have sold, and the best way to get more: from enemies you have met and merchants you know.

The page of each of them always has the same rows, so you find everything in the same spot; what does not apply is faded. **Range** is one of these: Target (only the one you choose), Target AOE (the one you choose and everyone around it), Self, and Character AOE (everyone around the one who uses it), which only some enemies have. **Distance** and **AOE Size** use the same measure as the Range of weapons, where a sword has 10 and a bow 100. The (?) below explains every word.

**Your Notes** on an item's page is for whatever you want to remember, such as why you kept a sword or what to come back for with more gil. A small sign marks the item in the list, "With a Note" above the list shows only those, and the page you see at the start lists them too. Notes belong to one playthrough.

On the Map tab, **Who Can Use It** stands in a small box next to the item's page, at the top, so you see it without scrolling. All six Characters stand in one line, with the license below: a green ring means they can use it now, a lit up face can still learn it, and a greyed out one cannot, or has not joined your party yet. Click a face for the License Board: the square you need flashes three times in a stronger shade of its own color, then it keeps its golden glow. When you come back to the Licenses tab later, the square you had picked lights up once. A click anywhere on its top bar folds the box to that bar, and another click opens it again; the (?) explains it. Options > Show and Hide turns the box or the (?) off, and then the list is inside the page.

## Shops

**Shops** lists every merchant, zone by zone. A check marks the ones you have discovered: talk to a merchant in the game and it appears by itself, with the name and goods. A zone gets a check of its own once you know all its merchants. In the Open World Randomizer a dashed circle means you cannot get there yet. Type an item to see which of your merchants sell it.

The sign in front of a merchant tells what they sell, and the buttons above the list pick one kind of shop. A merchant's goods take two lines each: the name, the lettered effect pictures and the price on top, Attack or Defense, the bonuses and the faces of all six Characters below. What finds no room next to the faces stands beside the name. Magicks show MP, Potency and Element, and Items and Technicks what they do, such as "Restores 450 HP". Next to weapons, armor and accessories, a small box on the Map tab lists the Items, Magicks and Technicks with their prices; it folds away like the one for "Who Can Use It".

Airship shops sell something else on each route, so each route has its own line. A merchant who moves on, such as Dyce, is listed in both places.

## Moogle Hints

If your seed was made with "Hints from Moogles", the app has a **Hints** tab. It keeps every line a moogle told you, sorted by zone, with what is there and where. Click a line to go to the place. Lines are ticked off by themselves once you have the reward or opened the treasure; click a circle to do it by hand.

- The map-selling moogles have one hint for each award in the Sky Pirate's Den and five for the Dusty Letter. The number on the tab says how many are waiting for you.
- The same hint also shows on the page of the place, the reward and the item.
- All settings work: Exact, Vague Type, Vague Area, Unknown but Exact Location and Random. A vague hint is shown just as vaguely as the moogle said it.
- The 14 moogles who give out hints are always listed, because they never move. Each of them gives you every hint you have earned. **Show the moogles on the map** marks them there too.
- **Show every hint** is the full spoiler: it also lists the ones you have not heard, marked as such. It only counts for the playthrough you are in and only for this tab.
- The stream overlay leaves hints out.
- Things a party member starts with are ticked off by hand, unless it is a magick or technick.

## Licenses

**Licenses** shows the license boards of your party with the name on every square. Bright squares are learned, outlined ones can be learned next. Click a face under "Who Can Use It" on an item's page: the board opens with the square lit up, the cheapest way to it numbered, and the LP it takes in the line above the board. The small number in the corner of a square says how many of its items you have; point at the square for their names. The page of a license first shows all six Characters, one below the other: who has learned it, and how much LP and how many squares the others still need. Below that, "What It Unlocks" lists its items with their stats and marks the ones you have. Passives have no items: "What It Gives" says what they do, in the words of your game. Boards of a seed are shown as the seed has them. "Show all twelve boards" also shows the ones nobody has.

## Action Log

The buttons on top choose what you see:

- **Loot**: your latest finds, described below.
- **Everything**: finds, purchases, new kinds of enemies and milestones in one list.
- **Enemies**: every kind you defeated, how often, and the first and last time with date, clock and play time. The game counts them itself, up to 254 of a kind. A few kinds that look alike share one number, such as Wolf and Alpha Wolf.
- **Milestones**: bosses, hunts, key items, rewards, new places, new party members, and every Game Over with what it cost you.
- **Numbers**: play time, Game Overs, attacks, magicks, technicks, Quickenings (Mist), Espers called, items used, knock-outs, steals, gil, treasures, and where you spend your time. The buttons with the faces choose between everybody and one character alone, with what they use the most and their share of everything the party does.

Totals such as "enemies defeated" come from the game and cover the whole run. What the game does not note is only known from when the app was open: who attacked, which spell it was and who cast it, Quickenings, Espers, Game Overs, and the time of a first kill.

After a defeat the log goes back along with everything else, except for the Game Over itself.

### Loot

**Loot** lists what you found, bought or saw in a shop, the newest first, with the place, the time and the item's stats. Attack and Defense share a column, one title above the other, and so do Evade and Magick Resist. Click a column title to sort by it and "When" to go back to the newest first.

Where there is no room for a column each, the small effect pictures carry letters: **E** element, **OH** on hit, **B** boost, **A** absorb, **Im** immune, **H** half damage, **W** weak, **Eq** a status you have while wearing it. The order is always the same as in the Items table.

## Enemies and Bosses

Both are in the Enemies tab; the buttons on top choose between Monsters and Bosses.

**Monsters** lists who lives where, with level, HP, EXP and what they carry. Pick a place on the left ("Where You Are" follows the game), set a level range, or type a name, place or item. Click a column title to sort. Enemies you have not met are listed as "Unknown Enemy" with the place where they live; a box above the list shows their names. What they carry stays hidden in a randomized game until you tick the box for it.

What an enemy carries is listed with real percentages: drops for each chain level, steals with and without Thief's Cuffs, and poaching. While you play, the level of your chain is marked. The drop numbers come from the running game, so a mod that changes them is included, and mods that make every steal or drop succeed are recognized. The same goes for The Insurgent's Curated Shades, which decides what the Technick Shades of Black casts: the app reads its list from the running game. A yellow box on the pages of Steal, Shades of Black and the enemies says when a mod changes something. To see the chances of the game itself instead, use Options > Show and Hide.

Every enemy's page looks like the page of a weapon: two boxes with its stats, and one with the element of its attack, what a hit can cause, and what it boosts, absorbs, is immune to or weak to, along with the status effects it has from the start. The (?) below explains the words. Then come its other abilities, its passives, the loot you need for the Bazaar, how often you defeated it, where to find it and what it carries. Everything is always in the same spot, with "None" where there is nothing. A randomizer can change the weapons of enemies, which is why a slime may give you Bravery when it hits. The list shows weaknesses too, and you can filter for them ("weak: fire"). If you want to earn it, tick "Show weaknesses and attacks only once I have Libra".

Mods that make every steal succeed do nothing next to The Insurgent's Forge, which has its own rules for stealing. The app notices that and shows the usual chances. "Always Show the Real Chances" in Options > Show and Hide shows the chances of the game itself even when a mod changes them; a note then says so.

Levels and stats differ from fight to fight and from place to place. The app shows one number, the value in the middle, rounded up; untick "Show the Middle Value" for lowest to highest. Point at a value on an enemy's page for its range.

The same enemy can be much stronger in another place. Its page shows the numbers of the place you came from; choose another one under "Where to Find It". Opened from the list of all places, its numbers are for all of them together.

On the map every kind of enemy has a marker of its own. Some rare ones take the place of a normal enemy by chance; theirs stands right next to it and says whose place it takes. The game has no proper map of the Bahamut and of a few small rooms. The app draws their real floor there, read from the ground the characters walk on.

**Bosses** ticks off every story boss, esper, optional boss, hunt and rare enemy as soon as you win. You can also tick them by hand. The place is always shown, also for bosses you do not know yet. With "Show what they carry" ticked, you can also filter by item.

The Open World Randomizer accepts the first 32 hunts for you when a new game starts. You can go straight for the mark and collect the reward from the client afterwards. The clan hunts still start with their bill.

## RNG

The game decides its luck with one long line of random numbers that is fixed in advance, and everything that happens uses up the next few. This tab reads that line and says in plain words what comes next. One step is one number used.

- **Treasures Here**: every treasure of the area, also the ones you opened before, with what it gives if you open it now. For gil it shows the most you could get and in how many steps that comes. Names of items stay hidden until you open the treasure or allow treasure contents.
- **Stealing**: what the enemies around you have to steal, three squares each with a border for common, uncommon and rare. The one you target comes first, then the closest. Below that: what a steal gives now, and when the next rare one comes, with and without Thief's Cuffs. What an enemy carries stays hidden until you show it, for one enemy or for all.
- **What Uses Steps**: how many steps your spells and attacks take. The app counts while you play. Once it knows an action that always takes the same number, it suggests how to reach a step ("3 × Cure").
- **Was It Right?**: every treasure you open is compared with what the page said right before.
- **The Numbers**: the plain table for everybody who likes it.

The Open World Randomizer removes most of the small chances: nearly every treasure is always there and holds either gil or one certain item. What is left to luck is the amount of gil. Mods that make every steal succeed or every treasure appear are recognized, and a box on top says so.

The roll for a steal is the same for every enemy. If it lands on rare and the enemy has no rare item, the steal gives nothing.

Whether a treasure is there at all is decided when you enter the area, so the page only says how likely it was. Enemies use up numbers too: the fewer around you, the better the forecast.

## Left Behind

Good things you never had although you came close, the best first, and what kept you from getting them: a treasure left closed, a merchant you never met or did not buy from, a quest or hunt you did not finish, an enemy that never dropped it, Bazaar goods you had loot for, or a place one door further.

It gives away where things are, so it opens by itself only once you have beaten the game. "Look now anyway" asks once more, and key items stay out of the list until the game is beaten.

## While You Play

Highlight an item in a shop or a menu of the game, or target an enemy, and press L2 (LT on an Xbox controller): its page opens in the app. In Options > While You Play, "Press Your Own" records any button, key or combination: press them together and let go. There are ready-made ones to choose from as well, for the controller and for the keyboard, or it can happen without a button. Letters and numbers on their own only count while the game is in front.

"What the Button Shows" on the same page chooses whether the button is for items, for enemies or for both, and how many seconds you have to hold it for each. This helps if the button does something else in the game as well: the Randomizer shows the treasures left with L2.

The app only sees that you press the button; it still does in the game what it always does. The last line there says what the app saw, so you can try it.

An item you have just found shows its page for some seconds, then the page from before comes back. When you talk to a merchant, their page opens, and when you leave the shop, the page from before comes back. The same goes for a page you opened with the button: it goes away once you close that menu. If you have clicked on to something else in the app, it stays. Each of these has its own checkbox in Options > Show and Hide.

## Beating the game

"Finish the game" is the first goal in Options > Goals and is on until you choose something else. The app then names your next step, such as "Find the Writ of Transit" or "Take the Strahl to Bahamut". You can also write an objective of your own there; it shows in the app and on the stream overlay until you delete it.

Every Open World seed ends the same way, with the last fight on the Bahamut. A Writ of Transit and a Systems Access Key open it. Cid in the Pharos holds the Writ unless your seed was made without that option. To fight him you need three Access Keys, three Black Orbs, the Sword of Kings or the Treaty-Blade, and two of the Dawn Shard, the Goddess's Magicite and the Manufacted Nethicite. The panel on the right and the stream overlay tick these off. Everything else can be skipped unless it gives you one of them.

A closed place shows the easiest ways to get there: what you still miss, what the way leads through, and who has to be beaten first.

In the original game and other randomizers the goal counts the story bosses.

**Progress in percent**: the key items you need to reach and fight Cid count for 80%. With the Writ of Transit it is 90%, with a Systems Access Key as well 95%, and the last fight makes it 100%. If the Writ is hidden somewhere in your seed, every reward and treasure you look into counts instead, up to 80%. With several goals it is their average.

## Info Bar

A line at the bottom or the top of the app for whatever people should know about your run, for example "Difficulty: Hopeless | Shops: random". Write it in Options > Info Bar.

The app can add facts of its own: the Randomizer's version, the seed number, your progress, the hours played, the hours in your save, the current objective, where you are, gil, enemies and bosses defeated, espers, hunts, treasures, rewards, and the name of the playthrough. Tick the ones you want and put them in order with the arrows. The line can be written from left to right, from right to left, or centered at the top. A sample above the list shows how it looks before you save.

The same line can stand on the stream overlay, with a place and a direction of its own there.

## Stream Overlay

Options > Stream Overlay has an address to add in OBS as a Browser source, 1920 wide and 1080 high. It is as big as the whole picture and stays one source, however many places you use. The small picture on that page shows at once what a change does, before you save. "Big Preview" opens it in its real size.

Every part has a place, a time and a position in the order: where you are, the current objective, latest finds, latest seen in shops, key items that still help, treasures left in the area you are in, and the Info Bar.

**Where** it goes:

- **Thin Bar** at the top or the bottom. The game keeps its texts and menus out of that strip.
- **Panel Over the Game** at the top, left, right or bottom. It stays clear of the battle display, but covers part of the menus. While you are in a shop it makes room for the goods.
- **Column Beside the Game**, left or right. Nothing is covered, but the game gets smaller. In OBS, make it 1560 wide and 878 high, or 1200 wide and 675 high with a column on both sides.

You can use as many places at the same time as you like, for example a panel on the left and a thin bar with the Info Bar at the bottom. Each place has its own **Direction**: a bar runs from left to right, from right to left or is centered, and the others fill up from the top down or from the bottom up. The arrows change the order. If there is not enough room, the page names what does not fit. On stream the oldest things go first then, and after them the lowest parts of your list.

**When** it is there: always, or only for a time. That can be some seconds after something new, treasures until all are opened, or shop goods while you are in a shop. You choose the seconds. A part that goes fades away and leaves its room to the others. At first only the treasures do that, 15 seconds after the last one is opened.

**In a shop**, "Latest Seen in Shops" takes the place of the other parts if it stands in a panel over the game: it lists what the merchant sells, with prices and stats, at the side you chose and below the shop's own window, every time you visit. Long lists have pages, and "Swap Pages Every" sets how many seconds each page stays. With "Show while in a Shop, Hide After" the list stays for the seconds you chose after you leave, just as it was in the shop, and then the other parts come back. "Show the Hidden Overlays Again as Soon as I Leave a Shop" shows both next to each other instead. The buttons below the picture switch it between playing and a shop.

"Hide the Golden Line on Thin Bars" takes away the line at the edge of the bar. The text of the Info Bar is as big as the bar allows, so it can be read in a small player too; the more there is to say, the smaller it gets.

Tick what you are going for: finishing the game, all bosses, espers, hunts, clan bosses or every reward (Options > Goals). Key items disappear from the overlay once they no longer help with your goals.

The overlay never shows where something is hidden. Latest finds are only things you found; what a merchant sells is only in the part about shops, and what you buy is in neither. Finds and goods show their most important stats. The overlay works as long as the app is open. You can minimize the app, but do not close it. After an update of the app, the overlay in OBS loads the new version by itself.

The address only works on your own PC, so it can be seen on stream. Options keeps your folder path hidden until you ask for it.

## Randomizers

The rules, rewards and key items follow the Open World Randomizer 0.8.2.69 (the beta). Choose "Open World Randomizer" under Options > Game to use them. With 0.8.1.10 some places open in another way than the app says.

Shop goods, prices, item stats, licenses, rewards and bazaar recipes are read from the running game, so they always match your seed. They stay hidden until you find them or press a "Show" button, and they are remembered while the game is closed.

Treasures and enemies (who they are, level, stats and drops) come from the files your randomizer made. The app looks for them in your game folder (the Randomizer's `rando` folder first); you can choose another folder in Options. A new seed is noticed when the app or the game starts.

## Look

Options has text size, map colors and the choice between the game's item icons and the License Board icons. The page with the details and the two loot windows on the map can each be on the left or on the right. In a window narrower than 760 pixels, the details page stands below the map or the list, and a click takes you to it. **Show and Hide** has all checkboxes that decide what the app shows in one place. They are the same ones as next to the lists.

## Edit Mode

Options > Edit Mode lets you change the app yourself, for every playthrough:

- **Names and Icons on the map**: click one to select it. Drag it with the mouse, or press the Arrow Keys to move it by 1 pixel. Hold a key to keep it moving, and hold Shift to move it by 10 pixels. A line shows where the eye sees the middle of the area and turns gold when the name stands exactly there. Hold Alt while you drag to turn off the snapping. You can move the faint names as well.
- **Texts**: right-click any text to change it, also names on the map, the (?) and the effect of an item, magick or technick. The effect in the list and every row on the page on the right have texts of their own. If the same words also stand elsewhere, choose **Only Here** or **Everywhere**.

Every change is saved right away. Ctrl + Z undoes the last one, and Options > Edit Mode lists all of them, each with a button that undoes it.

The changes are kept in `my-progress/settings.json` under `edits`.

## Version and updates

Options > About has the version, the credits, the author's pages and the button "Check for Updates". It asks GitHub for the newest version number only when you click it, or at every start if you tick that. If there is a new version, a small dot appears next to Options. For this the app has to know its page: `app/about.json` holds the version, who made it (`by`), their pages (`links`) and the page on GitHub as `name/repository` (`page`).

Options > Patch Notes says what is new in each version. The lines are in `app/about.json` under `notes`, sorted by topic.

## Reports

Options > Report: choose a reason and a topic, then GitHub, the Google Form or Discord. The Quick Info holds both, the app's version, the Randomizer's version, the seed and the last errors, if there were any. No names and no folders are in it, and nothing is sent by itself. `app/about.json` holds the address of the form (`form`), with `{info}` where the Quick Info belongs. Without an address its button does not show.

The number of a seed alone does not bring back the same game, because the settings of the Randomizer count as well. Its History page has both in one text: "Share String" copies it, and "Load a seed from a seed string" makes the same seed again.

## Your progress

Saved in `my-progress/playthroughs`, one folder each, called like the playthrough in the app, for example `Seed 1234`. `progress.json` is the checklist (the version before it is in `progress.json.bak`), `seed.json` the copy of the seed, `game.json` what was last read about shops and items. `my-progress/settings.json` holds the options. A new installation starts with the ones in `app/defaults.json`; changing that file later does not touch yours. Progress from an older version of the app becomes the first playthrough. When you name a playthrough in the app, its folder gets the new name too. Folders from before, which had only a number, are renamed by themselves.

## Not covered

- An enemy's level is a range in the game's data, such as 39 to 42. HP and stats for that range are worked out from the data, not measured in a fight.
- The hunt for Ba'Gamnan is only ticked off with its reward.
- Saves of the same playthrough share one checklist, and loading an older save takes back what came after it. What you ticked by hand stays. So does what was found while the app had no play time next to it (before December 23, 2026): for an item like that, open it and choose **I lost it, take it off my list**. The button is there while you have none of it.
- Two runs of the same seed can look alike in the first minutes. If you load such an early save, check that the right playthrough is open.
- Gambits you own are not read from the game; merchants do list them.
- What scenes and minigames hand out was read from the game's scripts, not played through. In Open World some of these scenes may never happen.
- Enemies of the Trials are not listed, only the treasures there.
- The game's small icons are matched to weapons, armor and accessories exactly. For loot, magicks and other items the app picks one icon per kind.
- License and job names come from the seed's files. If a randomizer changes them and the app cannot read its files, you see the original names, and a character's face only appears for licenses they have learned.
- The percentages for steals and poaching are worked out from the game's rules, those for drops are read from its table. They were not counted in fights.
- The directions in the Great Crystal come from the game's scripts and were not walked through.
- With a real Open World seed, the start of a run has been checked in the running game: location, items, gil, the first merchant and the list of opened treasures. Everything later has only been tested with a simulated game.
- Ways, crystals, blocked paths and the shiny spots were read from the game's scripts and compared with the Randomizer's rules, not walked through.
- Recording your own buttons and going back to the page from before a shop have only been tested with a simulated game.
- The total of the hours played, the goods on the stream overlay and the marks that move apart have only been tested with a simulated game.
- What an enemy "can do" is everything its script allows. It may never use some of it.
- Four quests that take a key item (Shadestone, Sunstone, Sword of the Order, Dragon Scale) are only ticked off if the app is open when you hand it over. You can tick them by hand.
