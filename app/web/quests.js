// What there is to do besides walking around: quests step by step, in the order they are done. Written after the scripts of the game and the Randomizer.
// A step: [the rewards it brings (or 'b:' and the boss it is about), what to do, the area to go to if it is not the one of the reward]

// the way through the story, as far as it is there in the Open World Randomizer
export const MAIN = [
  ['Tomaj\u2019s Gifts', [['9000 916B 916C', 'Speak to Tomaj in the Sandsea and take what he offers.']]],
  ['Shadestone and Sunstone', [
    ['9002', 'Speak to Masyua in the Nomad Village while Giza is dry.'],
    ['9001', 'Charge the Shadestone at the dark crystals in the dry Giza Plains, then see Masyua.'],
    ['905E', 'Take the Sunstone to Old Dalan in Lowtown.']]],
  ['Royal Palace', [
    ['912F', 'With the Crescent Stone, take the side door in Lowtown that leads to the Garamsythe Waterway. Go through the palace to its treasury.'],
    ['9130', 'After the palace and the Nalbina Dungeons, speak to Burrogh in the Barheim Passage.'],
    ['905F', 'Show the Goddess\u2019s Magicite to Old Dalan in Lowtown.'],
    ['911E', 'Take the Sword of the Order to Balzac in Lowtown. Someone joins you.']]],
  ['Dreadnought Leviathan', [
    ['9060', 'Speak to the guard on Travica Way in Bhujerba. He wants to see Basch or the Goddess\u2019s Magicite. On board, win the fight in the Central Brig Access.', 'rsn_d01'],
    ['9061', 'Open Brig No. 1 with its key and look into the urn there.'],
    ['912C', 'Fight your way to the Port Section.']]],
  ['Tomb of Raithwall', [
    ['9190', 'Defeat the Esper that guards the tomb.'],
    ['912E', 'Take what lies in the Chamber of First Light.'],
    ['918E', 'Go back to the entrance, touch the device in the Valley of the Dead and win the fight against Vossler.', 'rwg_a01']]],
  ['Jahara and Eruyt Village', [
    ['911F', 'Speak to Great-chief Uball-Ka in Jahara. He wants to see the Dawn Shard.'],
    ['9131', 'Look for Mjrn in Eruyt Village, find Mjrn in the Henne Mines and win the fight there. Then return to the village.']]],
  ['Stilshrine and Mt. Bur-Omisace', [
    ['9191', 'Use the Dawn Shard in the Stilshrine of Miriam and defeat the Esper there.'],
    ['9132', 'Take the sword in the Vault of the Champion.'],
    ['916F', 'Show the Sword of Kings on Mt. Bur-Omisace and defeat Judge Bergan. Then speak to the acolyte on the Temple Grounds.']]],
  ['Sochen Cave Palace', [
    ['9133', 'Take the job from the boy on the Chosen Path, or from his father at the Nameless Spring.'],
    ['9052', 'Defeat the mandragoras in the Sochen Cave Palace and return for your pay.']]],
  ['Archades and the Draklor Laboratory', [
    ['9151', 'Three Pinewood Chops or the Sandalwood Chop get you a cab to Tsenoble, and from there into the laboratory. Search its 67th floor.'],
    ['918D', 'With the Lab Access Card, go up to the Energy Transitarium and defeat Cid.']]],
  ['Giruvegan', [
    ['9192', 'Cross the Feywood with Belias on your side, pass Giruvegan and the Great Crystal, and defeat the Esper at the end.'],
    ['9152', 'Go on after that fight. The Occuria have something for you.']]],
  ['Pharos at Ridorana', [
    ['9193', 'Climb to Heaven\u2019s Challenge. The First Ascent takes three Black Orbs.'],
    ['918F', 'At the top, defeat Cid and his Esper. The way there takes a sword and two pieces of magicite.']]],
];

export const QUESTS = [
  ['The Patient in the Desert', [
    ['9081', 'Take the Cactus Flower to Dantro\u2019s wife in the South Bank Village, once Vossler is beaten.'],
    ['916E', 'Bring the patient semclam shells from the river bank, nebralim from the crates at the Outpost and valeblossom dew from the cliffs in the Broken Sands. Then speak to the patient.']]],
  ['The Cactoid Family', [['908A', 'Find Dran, the lost son, on the south bank and bring him to his family in the North Bank Village.']]],
  ['The Sandstorm', [
    ['9170', 'Search the roots of the Dynast-Cactoid in the Windtrace Dunes.'],
    ['9171', 'Take the Wind Globe to Rimzat at the Westgate of Rabanastre.'],
    ['b:A03', 'The Windvane shows the way through the storm to the Earth Tyrant.']]],
  ['Sorbet\u2019s Broken Key', [
    ['9173', 'Give the Broken Key to Sorbet at the Westgate of Rabanastre.'],
    ['b:A1C', 'Use the Sluice Gate Key at the controls of the Garamsythe Waterway. Behind the gates waits an Esper.']]],
  ['The Broken Medallion', [
    ['9185', 'Read the letter on the table in the empty house in Lowtown.'],
    ['9186', 'Work the sluice gates in the Garamsythe Waterway the way the letter says, then search the Central Waterway Control.'],
    ['9187', 'Speak to the woman at the fountain in the Southern Plaza who has lost her memory. Her brother is the Imperial in Yugri\u2019s Magicks.'],
    ['917C', 'Return the Stolen Articles to the thief in Lowtown.'],
    ['9188', 'Speak to the Nu Mou in Charlotte\u2019s Magickery in Archades about the medallion, then find the man who bought it in Old Archades.'],
    ['9189 918A 918B', 'Show every fragment to the Nu Mou in Old Dalan\u2019s house, and take the Moonsilver Medallion back to the one in Archades. Then meet them in Overlooking Eternity.'],
    ['918C', 'Open the doors in the Necrohol of Nabudis with the medallions and defeat both guardians.'],
    ['b:A1A', 'The Medallion of Might opens the last door.']]],
  ['Lesina\u2019s Fever', [['9062', 'Take the Errmonea Leaf to Lesina in the Nomad Village, once the Hunt for Enkelados is done.']]],
  ['Pilika\u2019s Diary', [
    ['9175', 'Hunt the rocktoise for Pilika in Bhujerba, then speak to Pilika again.'],
    ['9176', 'The Merchant\u2019s Armband gets you upstairs in Clio\u2019s Technicks. The diary is there.'],
    ['908D', 'Bring Pilika\u2019s Diary back.']]],
  ['The Wyrm Philosopher', [
    ['9182', 'Return the Viera Rucksack to the Viera in the Whitecap, after the Hunt for Vyraal.'],
    ['9183', 'Take the Dragon Scale to the philosopher at windmill no. 10.'],
    ['b:A18', 'The Ageworn Key opens the lair of the Hell Wyrm in the Sochen Cave Palace.']]],
  ['Ann\u2019s Sisters', [
    ['9184', 'Listen to Ann, a chief steward on the Skyferry, and take her letter.', 'asp_a02'],
    ['906C', 'Show Ann\u2019s Letter to her six sisters. Each of them works on another route, so it takes all five Aeropasses.', 'asp_a02']]],
  ['Cockatrices on the Run', [
    ['90AF', 'Look into the urn on the Tracks of the Beast while it rains in Giza.'],
    ['9063', 'With the Feather of the Flock, speak to the Cockatrice in the North End of Rabanastre.'],
    ['90B0', 'Speak to Great-chief Uball-Ka in Jahara about the Cockatrice in the village.'],
    ['9064', 'Give the Gift of the Great-chief to the Cockatrice Shurry in Jahara.'],
    ['9065', 'Find the Cockatrice that hides among the Chocobos on Sea Breeze Lane.'],
    ['9066', 'Get Sassan across the river to the North Bank Village. Sassan is afraid of Nathyl.'],
    ['9067', 'In Eruyt Village, collect dewdrop pebbles for the Cockatrice and cheer up Mjrn with them.'],
    ['9068', 'Speak to the Cockatrice in the Grand Arcade of Archades.'],
    ['9069', 'When all of them are home, see Terra in the Nomad Village.']]],
  ['The Gate in the Salikawood', [
    ['90CA', 'Speak to the Moogle Boss at the gate.'],
    ['908E', 'Give Kupo Nuts to the Moogles who loaf about in the Salikawood, then return to their boss. This also opens the way to the Phon Coast.']]],
  ['The Treasure of the Urutan', [
    ['b:A6A', 'Speak to the Moogle at the Sandscale Bank, then defeat the Urutan Eater.'],
    ['912D', 'Return to the Sandscale Bank and pick the berries of the flower there.']]],
  ['A Viera Looks for Love', [['9056', 'Follow the Viera Wayfarer through Rabanastre, from the Southgate to the Sandsea, and find someone for her.', 'rbn_a18']]],
  ['Ktjn\u2019s New Life', [['9058', 'Speak to Ktjn whenever you meet the young Viera in Rabanastre: in the North End, the Bazaar, Migelo\u2019s and the Clan Hall.']]],
  ['Jovy and the Bestiary', [['906A', 'Do the five Hunts in which Jovy turns up: Atomos, Roblon, Goliath, Deathscythe and Carrot. Then go to the West Ward of Nalbina.']]],
  ['The Greedy Chocobo', [['906E 906F 9057 9070 9059', 'Pick up the mysterious glints around the Outpost. A Chocobo buries shiny things there, five in all.']]],
  ['The Footrace', [['908F', 'Win the footrace on Saccio Lane in Balfonheim.']]],
];

// what belongs to a hunt besides the reward of the client: number of the hunt -> [reward, what it is]
export const WITH_HUNT = {
  3: ['916D', 'Defeat it and take what it leaves behind'], 6: ['9172', 'Defeat it and take what it leaves behind'], 9: ['9180', 'Defeat it and take what it leaves behind'], 10: ['9174', 'Defeat it and take what it leaves behind'],
  11: ['9178', 'Defeat it and take what it leaves behind'], 14: ['9177', 'Defeat it and take what it leaves behind'], 21: ['9181', 'Defeat it and take what it leaves behind'], 22: ['9179', 'Defeat it and take what it leaves behind'],
  31: ['917F', 'Defeat it and take what it leaves behind'], 35: ['917B', 'Defeat it and take what it leaves behind'],
  36: ['917A', 'Nanau at the Crystal Glade gives you something for this Hunt'], 38: ['917D', 'Niray gives you something for this Hunt'],
  40: ['917E', 'The man who fell from Bhujerba, at the Hunters\u2019 Camp, knows more about this place'],
};

// people who move on from place to place. The game counts how far one has followed them: that number tells where they are right now
export const TRAIL = {
  9056: [ // [the count at that point, area, spot, what to do there]
    [0, 'rbn_a18', [128.9, 171.7], 'Speak to the Viera Wayfarer at the Southgate.'],
    [1, 'rbn_a12', [132, 9.9], 'She has gone to Yamoora\u2019s Gambits. Speak to her there.'],
    [2, 'rbn_a16', [56.9, 52.7], 'She waits in the Sandsea. Hear what she is looking for.'],
    [3, 'rbn_a04', [64.9, 64.6], 'Two men have fallen for her: one stands in the Southern Plaza, the other is Lord Vain in Yamoora\u2019s Gambits. Promise one of them to put in a word.'],
    [4, 'rbn_a16', [56.9, 52.7], 'Tell the Viera in the Sandsea about him.'],
    [5, 'rbn_a04', [64.9, 64.6], 'Bring the answer to the man you spoke for, in the Southern Plaza or in Yamoora\u2019s Gambits. The Viera is with him and thanks you.']],
};
export const stageOf = (id, live) => TRAIL[id] && live?.stages?.[id] != null ? TRAIL[id].findLast(t => t[0] <= live.stages[id]) || null : null; // the point one has reached, while the game runs

// reward -> [the quest it belongs to, what to do for it, where, which list has it]
export const STEPS = new Map([['main', MAIN], ['quests', QUESTS]].flatMap(([list, all]) => all.flatMap(([name, steps]) => steps.flatMap(([ids, text, at]) => ids.split(' ').map(id => [id, { name, text, at, list }])))));
