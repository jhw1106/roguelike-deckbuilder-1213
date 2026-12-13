// Emberfall Spire — card, relic, potion and enemy data.
// Every name, number and effect below is original to this game: a lantern
// keeper climbs a drowned spire, spending Ember (energy) on spark and tide
// cards while reading each enemy's declared intent before it acts.

// Card fields: cost, type (attack/skill/power), rarity, target
// (enemy/all/self/none), text with {d} damage {b} block placeholders,
// and an effect list the engine resolves in order.
export const CARDS = {
  strike:      { name:'Spark Strike', cost:1, type:'attack', rarity:'starter', target:'enemy', dmg:7,  up:{dmg:10},  glyph:'✦', hue:28,  text:'Deal {d} damage.' },
  guard:       { name:'Lantern Guard', cost:1, type:'skill', rarity:'starter', target:'self', block:6, up:{block:9}, glyph:'◈', hue:45, text:'Gain {b} Block.' },
  jab:         { name:'Quick Jab', cost:0, type:'attack', rarity:'common', target:'enemy', dmg:4, up:{dmg:6}, glyph:'➤', hue:18, text:'Deal {d} damage.' },
  cleave:      { name:'Arc Sweep', cost:1, type:'attack', rarity:'common', target:'all', dmg:6, up:{dmg:9}, glyph:'☄', hue:32, text:'Deal {d} damage to ALL enemies.' },
  heavy:       { name:'Anvil Drop', cost:2, type:'attack', rarity:'common', target:'enemy', dmg:14, up:{dmg:19}, glyph:'⚒', hue:12, text:'Deal {d} damage.' },
  twin:        { name:'Twin Sparks', cost:1, type:'attack', rarity:'common', target:'enemy', dmg:4, hits:2, up:{dmg:6}, glyph:'✧', hue:38, text:'Deal {d} damage twice.' },
  venom:       { name:'Cinder Venom', cost:1, type:'attack', rarity:'common', target:'enemy', dmg:3, poison:3, up:{dmg:5,poison:5}, glyph:'☠', hue:95, text:'Deal {d} damage. Apply {p} Burn.' },
  expose:      { name:'Expose', cost:1, type:'skill', rarity:'common', target:'enemy', vuln:2, up:{vuln:3}, glyph:'◎', hue:275, text:'Apply {v} Vulnerable. (Takes 50% more attack damage.)' },
  weaken:      { name:'Dimming Mist', cost:1, type:'skill', rarity:'common', target:'all', weak:2, up:{weak:3}, glyph:'≋', hue:210, text:'Apply {w} Weak to ALL enemies. (They deal 25% less.)' },
  shrug:       { name:'Shrug Off', cost:1, type:'skill', rarity:'common', target:'self', block:8, draw:1, up:{block:11}, glyph:'⛨', hue:200, text:'Gain {b} Block. Draw 1 card.' },
  surge:       { name:'Ember Surge', cost:0, type:'skill', rarity:'common', target:'self', energy:1, exhaust:true, up:{energy:2}, glyph:'♨', hue:24, text:'Gain {e} Ember. Exhaust.' },
  focus:       { name:'Kindle', cost:1, type:'power', rarity:'uncommon', target:'self', strength:2, up:{strength:3}, glyph:'♜', hue:8, text:'Gain {s} Strength. (Attacks deal +{s}.)' },
  plating:     { name:'Brass Plating', cost:1, type:'power', rarity:'uncommon', target:'self', plated:3, up:{plated:5}, glyph:'▦', hue:48, text:'At end of turn, gain {pl} Block.' },
  thornmail:   { name:'Thornmail', cost:1, type:'power', rarity:'uncommon', target:'self', thorns:3, up:{thorns:5}, glyph:'✜', hue:130, text:'Gain {t} Thorns. (Attackers take {t}.)' },
  regen:       { name:'Warm Hearth', cost:2, type:'power', rarity:'uncommon', target:'self', regen:4, up:{regen:6}, glyph:'♥', hue:340, text:'Heal {r} HP at start of each turn.' },
  whirl:       { name:'Cyclone of Coals', cost:2, type:'attack', rarity:'uncommon', target:'all', dmg:9, up:{dmg:13}, glyph:'༄', hue:20, text:'Deal {d} damage to ALL enemies.' },
  pierce:      { name:'Glass Lance', cost:1, type:'attack', rarity:'uncommon', target:'enemy', dmg:8, pierce:true, up:{dmg:12}, glyph:'†', hue:185, text:'Deal {d} damage. Ignores Block.' },
  drain:       { name:'Siphon Flame', cost:1, type:'attack', rarity:'uncommon', target:'enemy', dmg:7, heal:3, up:{dmg:10,heal:5}, glyph:'♡', hue:315, text:'Deal {d} damage. Heal {h} HP.' },
  barrage:     { name:'Ember Barrage', cost:2, type:'attack', rarity:'uncommon', target:'enemy', dmg:3, hits:4, up:{dmg:5}, glyph:'⁂', hue:30, text:'Deal {d} damage 4 times.' },
  fortify:     { name:'Bastion', cost:2, type:'skill', rarity:'uncommon', target:'self', block:16, up:{block:22}, glyph:'♖', hue:220, text:'Gain {b} Block.' },
  insight:     { name:'Farsight', cost:0, type:'skill', rarity:'uncommon', target:'self', draw:2, exhaust:true, up:{draw:3}, glyph:'☉', hue:260, text:'Draw {dr} cards. Exhaust.' },
  gamble:      { name:'Loaded Dice', cost:0, type:'skill', rarity:'uncommon', target:'self', draw:1, energy:1, exhaust:true, up:{draw:2}, glyph:'⚄', hue:290, text:'Draw {dr} card(s). Gain 1 Ember. Exhaust.' },
  immolate:    { name:'Immolate', cost:2, type:'attack', rarity:'rare', target:'all', dmg:14, poison:2, up:{dmg:20,poison:3}, glyph:'🔥', hue:14, text:'Deal {d} damage and apply {p} Burn to ALL enemies.' },
  execution:   { name:'Final Bell', cost:2, type:'attack', rarity:'rare', target:'enemy', dmg:10, execute:2, up:{dmg:14}, glyph:'♰', hue:0, text:'Deal {d} damage. Double if target is below half HP.' },
  nova:        { name:'Supernova', cost:3, type:'attack', rarity:'rare', target:'all', dmg:24, exhaust:true, up:{dmg:32}, glyph:'✹', hue:52, text:'Deal {d} damage to ALL enemies. Exhaust.' },
  aegis:       { name:'Aegis of Dawn', cost:2, type:'skill', rarity:'rare', target:'self', block:12, strength:1, draw:1, up:{block:18}, glyph:'☀', hue:55, text:'Gain {b} Block, 1 Strength. Draw 1.' },
  frenzy:      { name:'Battle Frenzy', cost:1, type:'power', rarity:'rare', target:'self', frenzy:1, up:{frenzy:2}, glyph:'⚔', hue:350, text:'Whenever you play an Attack, draw {f} card(s) (once per turn).' },
  mirror:      { name:'Mirror Ward', cost:1, type:'skill', rarity:'rare', target:'self', block:6, reflect:true, up:{block:10}, glyph:'◇', hue:175, text:'Gain {b} Block. Reflect the next hit back at its source.' },
  phoenix:     { name:'Phoenix Feather', cost:1, type:'skill', rarity:'rare', target:'self', heal:8, exhaust:true, up:{heal:13}, glyph:'🪶', hue:36, text:'Heal {h} HP. Exhaust.' },
  curse:       { name:'Waterlogged', cost:1, type:'skill', rarity:'curse', target:'self', curse:true, glyph:'≈', hue:230, text:'Unplayable. Sits in your hand, dripping.' },
};

export const STARTER_DECK = ['strike','strike','strike','strike','strike','guard','guard','guard','guard','cleave','expose','shrug'];

export const RELICS = {
  emberheart:{ name:'Ember Heart', glyph:'♥', hue:10,  text:'+12 Max HP, heal 12.' },
  brasskey:  { name:'Brass Key', glyph:'⚷', hue:48,  text:'Start each combat with 8 Block.' },
  mothwing:  { name:'Moth Wing', glyph:'🦋', hue:280, text:'Draw +1 card on turn 1.' },
  coalsack:  { name:'Coal Sack', glyph:'⬢', hue:25,  text:'+1 Ember on turn 1.' },
  whetstone: { name:'Whetstone', glyph:'▭', hue:200, text:'Start each combat with 1 Strength.' },
  thornring: { name:'Thorn Ring', glyph:'✜', hue:130, text:'Start each combat with 2 Thorns.' },
  goldtooth: { name:'Gold Tooth', glyph:'◆', hue:52,  text:'Gain 25% more gold.' },
  lantern:   { name:'Second Lantern', glyph:'🏮', hue:35, text:'+1 Ember every turn.' },
  hourglass: { name:'Tide Hourglass', glyph:'⧗', hue:190, text:'Draw +1 card every turn.' },
  bloodvial: { name:'Blood Vial', glyph:'🩸', hue:350, text:'Heal 2 HP after each combat.' },
  ironfan:   { name:'Iron Fan', glyph:'❋', hue:160, text:'Enemies start combat with 1 Weak.' },
  luckycharm:{ name:'Lucky Charm', glyph:'☘', hue:120, text:'Card rewards offer 4 choices.' },
  anvil:     { name:'Pocket Anvil', glyph:'⚒', hue:220, text:'Rest sites also upgrade a card.' },
  mirrorShard:{ name:'Mirror Shard', glyph:'◇', hue:175, text:'Start each combat with Mirror Ward.' },
};

export const POTIONS = {
  fire:   { name:'Fire Potion', glyph:'🧪', hue:15,  text:'Deal 20 damage to an enemy.' },
  block:  { name:'Stone Potion', glyph:'🪨', hue:210, text:'Gain 12 Block.' },
  energy: { name:'Ember Potion', glyph:'🔶', hue:35,  text:'Gain 2 Ember.' },
  heal:   { name:'Mending Draught', glyph:'💚', hue:130, text:'Heal 15 HP.' },
  strength:{ name:'Giant Brew', glyph:'💪', hue:0,   text:'Gain 2 Strength this combat.' },
};

// Enemy kinds: hp range, art shape id, and a weighted intent pattern.
// Intent kinds: attack (dmg x hits), block, buff (strength), debuff
// (weak/vuln/frail on player), summon, charge (telegraphs a big hit).
export const ENEMIES = {
  moth:    { name:'Cinder Moth', hp:[22,28], shape:'moth', hue:28, moves:[['attack',7,1],['attack',5,2],['debuff',1,0]] },
  eel:     { name:'Tide Eel', hp:[26,33], shape:'eel', hue:190, moves:[['attack',9,1],['block',8,0],['attack',6,2]] },
  imp:     { name:'Coal Imp', hp:[20,26], shape:'imp', hue:12, moves:[['attack',6,1],['buff',2,0],['attack',10,1]] },
  wraith:  { name:'Drowned Wraith', hp:[28,35], shape:'wraith', hue:230, moves:[['attack',9,1],['debuff',2,0],['attack',6,2]] },
  golem:   { name:'Brass Golem', hp:[40,48], shape:'golem', hue:45, moves:[['attack',11,1],['block',12,0],['charge',0,0],['attack',17,1]] },
  cultist: { name:'Bell Cultist', hp:[28,35], shape:'cultist', hue:275, moves:[['buff',3,0],['attack',8,1],['attack',8,1]] },
  spider:  { name:'Glass Spider', hp:[24,30], shape:'spider', hue:165, moves:[['attack',5,3],['debuff',1,0],['attack',12,1]] },
  knight:  { name:'Sunken Knight', hp:[46,55], shape:'knight', hue:215, moves:[['attack',12,1],['block',14,0],['attack',8,2]] },
  hydra:   { name:'Lantern Hydra', hp:[60,72], shape:'hydra', hue:95, moves:[['attack',7,3],['buff',2,0],['attack',14,1]] },
  boss:    { name:'THE DROWNED BELL', hp:[132,132], shape:'bell', hue:260, moves:[['attack',14,1],['debuff',2,0],['attack',9,2],['block',18,0],['charge',0,0],['attack',22,1]] },
};

export const EVENTS = [
  { title:'The Sunken Shrine', body:'A shrine to a forgotten tide-god glows under black water. Coins glitter in its bowl.', choices:[
    { label:'Pray (+14 HP)', fx:{heal:14} }, { label:'Rob the bowl (+90 gold, gain Waterlogged)', fx:{gold:90,curse:1} }, { label:'Leave', fx:{} } ] },
  { title:'A Moth Merchant', body:'A moth in a waistcoat offers a card from under one wing. "No refunds. No questions."', choices:[
    { label:'Buy a rare card (-60 gold)', fx:{gold:-60,rareCard:1} }, { label:'Trade blood for a relic (-10 HP)', fx:{hp:-10,relic:1} }, { label:'Leave', fx:{} } ] },
  { title:'The Stairwell Duel', body:'A duelist blocks the stair, rapier raised. "First blood, keeper."', choices:[
    { label:'Duel (elite fight, double gold)', fx:{elite:1} }, { label:'Pay toll (-40 gold)', fx:{gold:-40} }, { label:'Sneak past (lose 6 HP)', fx:{hp:-6} } ] },
  { title:'Warm Springs', body:'Steam curls off a pool that smells of cedar and rain. Your pack feels lighter already.', choices:[
    { label:'Soak (heal 30% HP)', fx:{healPct:30} }, { label:'Sharpen cards (upgrade 2 random)', fx:{upgrade:2} }, { label:'Leave', fx:{} } ] },
  { title:'The Card Sharp', body:'"Double or nothing," grins the sharp, shuffling a deck that shuffles itself.', choices:[
    { label:'Bet 50 gold (50%: win 120)', fx:{gamble:50} }, { label:'Remove a card from your deck', fx:{remove:1} }, { label:'Leave', fx:{} } ] },
];

export const ASCENSIONS = [
  'No modifier', 'Enemies +10% HP', 'Enemies deal +1 damage', 'Start with Waterlogged curse',
  'Elites are stronger', 'Healing -25%', 'Boss gains 30 HP', 'Enemies +20% HP, +2 damage',
];
