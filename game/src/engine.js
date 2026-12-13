// Emberfall Spire — run, map and combat engine. Pure logic, no drawing:
// the renderer reads this state and the play-test drives it headlessly.
import { CARDS, STARTER_DECK, RELICS, POTIONS, ENEMIES, EVENTS } from './data.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const next = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  return {
    next,
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle: (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; },
    chance: (p) => next() < p,
  };
}

let uid = 1;
export const mkCard = (id, upgraded = false) => ({ uid: uid++, id, upgraded });
export const cardDef = (c) => {
  const d = CARDS[c.id];
  return c.upgraded && d.up ? { ...d, ...d.up, name: d.name + '+' } : d;
};

export function newRun(seed, ascension = 0) {
  const rng = makeRng(seed);
  const run = {
    seed, ascension, rng,
    hp: 80, maxHp: 80, gold: 99, floor: 0, act: 1,
    deck: STARTER_DECK.map((id) => mkCard(id)),
    relics: [], potions: [null, null, null],
    map: genMap(rng), node: null, visited: [],
    kills: 0, cardsPlayed: 0, damageDealt: 0, goldEarned: 0, startTime: Date.now(),
    over: null,
  };
  if (ascension >= 3) run.deck.push(mkCard('curse'));
  return run;
}

// Branching map: 15 floors, 2-4 nodes each, edges to the row above,
// guaranteed shop/rest before the boss, elites and events sprinkled in.
export function genMap(rng) {
  const rows = [];
  const kindsFor = (floor) => {
    if (floor === 14) return ['boss'];
    if (floor === 13) return ['rest', 'rest'];
    if (floor === 0) return ['battle', 'battle', 'battle'];
    const pool = ['battle', 'battle', 'battle', 'event', 'shop', 'rest'];
    if (floor >= 3) pool.push('elite', 'battle');
    if (floor >= 7) pool.push('elite', 'event');
    const n = rng.int(2, 4);
    const out = [];
    for (let i = 0; i < n; i++) out.push(rng.pick(pool));
    if (floor === 6 && !out.includes('shop')) out[0] = 'shop';
    if (floor === 9 && !out.includes('rest')) out[out.length - 1] = 'rest';
    return out;
  };
  for (let f = 0; f < 15; f++) {
    const kinds = kindsFor(f);
    rows.push(kinds.map((kind, i) => ({
      id: `${f}-${i}`, floor: f, col: i, cols: kinds.length, kind,
      x: 0, y: 0, next: [], done: false,
    })));
  }
  for (let f = 0; f < 14; f++) {
    for (const node of rows[f]) {
      const above = rows[f + 1];
      const near = above.filter((a) => Math.abs(a.col / Math.max(1, a.cols - 1) - node.col / Math.max(1, node.cols - 1)) < 0.75);
      const targets = near.length ? near : above;
      node.next.push(rng.pick(targets).id);
      if (rng.chance(0.45)) { const t = rng.pick(targets).id; if (!node.next.includes(t)) node.next.push(t); }
    }
    // every node above must be reachable
    for (const a of rows[f + 1]) {
      if (!rows[f].some((n) => n.next.includes(a.id))) rng.pick(rows[f]).next.push(a.id);
    }
  }
  return rows;
}

export const nodeById = (run, id) => run.map.flat().find((n) => n.id === id);
export function availableNodes(run) {
  if (!run.node) return run.map[0];
  const cur = nodeById(run, run.node);
  return cur.next.map((id) => nodeById(run, id)).filter((n) => !n.done);
}

function enemyGroup(run, kind) {
  const f = run.floor, rng = run.rng;
  if (kind === 'boss') return ['boss'];
  if (kind === 'elite') return [f < 8 ? 'golem' : rng.pick(['hydra', 'knight'])];
  const early = ['moth', 'eel', 'imp', 'spider'];
  const mid = ['wraith', 'cultist', 'spider', 'eel', 'imp'];
  const late = ['knight', 'wraith', 'cultist', 'golem'];
  const pool = f < 4 ? early : f < 9 ? mid : late;
  const n = f < 2 ? 1 : rng.chance(0.55) ? 2 : rng.chance(0.3) ? 3 : 1;
  return Array.from({ length: n }, () => rng.pick(pool));
}

export function startCombat(run, kind) {
  const rng = run.rng;
  const hpMul = 1 + (run.ascension >= 1 ? 0.10 : 0) + (run.ascension >= 7 ? 0.10 : 0) + (kind === 'elite' && run.ascension >= 4 ? 0.25 : 0);
  const enemies = enemyGroup(run, kind).map((id, i) => {
    const d = ENEMIES[id];
    let hp = Math.round(rng.int(d.hp[0], d.hp[1]) * hpMul * (1 + run.floor * 0.006));
    if (id === 'boss' && run.ascension >= 6) hp += 30;
    return {
      uid: uid++, id, name: d.name, shape: d.shape, hue: d.hue,
      hp, maxHp: hp, block: 0, strength: 0, weak: 0, vuln: 0, poison: 0,
      intent: null, moveIdx: rng.int(0, d.moves.length - 1), x: 0, y: 0, flash: 0, shake: 0, enraged: false,
    };
  });
  const c = {
    kind, enemies, turn: 0, energy: 0, maxEnergy: 3 + (run.relics.includes('lantern') ? 1 : 0),
    drawPile: rng.shuffle(run.deck.map((card) => ({ ...card }))),
    hand: [], discard: [], exhaust: [],
    block: run.relics.includes('brasskey') ? 8 : 0,
    strength: run.relics.includes('whetstone') ? 1 : 0,
    thorns: run.relics.includes('thornring') ? 2 : 0,
    plated: 0, regen: 0, frenzy: 0, frenzyUsed: false,
    weak: 0, frail: 0, reflect: run.relics.includes('mirrorShard'),
    log: [], over: null, selected: null,
  };
  if (run.relics.includes('ironfan')) enemies.forEach((e) => e.weak = 1);
  enemies.forEach((e) => rollIntent(run, c, e));
  return c;
}

export function rollIntent(run, c, e) {
  const d = ENEMIES[e.id];
  const move = d.moves[e.moveIdx % d.moves.length];
  e.moveIdx++;
  const dmgBonus = (run.ascension >= 2 ? 1 : 0) + (run.ascension >= 7 ? 1 : 0) + Math.floor(run.floor / 9);
  e.intent = { kind: move[0], amount: move[1] + (move[0] === 'attack' ? dmgBonus : 0), hits: move[2] || 1 };
}

export function drawCards(c, n) {
  for (let i = 0; i < n; i++) {
    if (!c.drawPile.length) {
      if (!c.discard.length) return;
      c.drawPile = c.discard.splice(0).reverse();
    }
    if (c.hand.length < 10) c.hand.push(c.drawPile.pop());
    else c.discard.push(c.drawPile.pop());
  }
}

export function startTurn(run, c, fx) {
  c.turn++;
  c.block = 0;
  c.energy = c.maxEnergy + (c.turn === 1 && run.relics.includes('coalsack') ? 1 : 0);
  c.frenzyUsed = false;
  if (c.regen) heal(run, c.regen, fx);
  const drawN = 5 + (run.relics.includes('hourglass') ? 1 : 0) + (c.turn === 1 && run.relics.includes('mothwing') ? 1 : 0);
  drawCards(c, drawN);
  log(c, `— Turn ${c.turn}: drew ${drawN}, ${c.energy} Ember —`);
}

export function heal(run, n, fx) {
  const amt = run.ascension >= 5 ? Math.floor(n * 0.75) : n;
  const before = run.hp;
  run.hp = Math.min(run.maxHp, run.hp + amt);
  if (fx && run.hp > before) fx.push({ kind: 'heal', amount: run.hp - before, target: 'player' });
  return run.hp - before;
}

export function log(c, s) { c.log.push(s); if (c.log.length > 40) c.log.shift(); }

function damageEnemy(run, c, e, raw, fx, pierce = false) {
  let dmg = raw;
  if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
  let blocked = 0;
  if (!pierce && e.block > 0) { blocked = Math.min(e.block, dmg); e.block -= blocked; dmg -= blocked; }
  e.hp -= dmg; e.flash = 1; e.shake = 1;
  run.damageDealt += dmg;
  fx.push({ kind: 'hit', amount: dmg, blocked, target: e.uid });
  log(c, `${e.name} takes ${dmg}${blocked ? ` (${blocked} blocked)` : ''}.`);
  if (e.hp <= 0) { run.kills++; log(c, `${e.name} is extinguished!`); fx.push({ kind: 'kill', target: e.uid }); }
  else if (e.id === 'boss' && !e.enraged && e.hp < e.maxHp / 2) {
    // Phase two: the bell cracks, tolls faster, and hits harder.
    e.enraged = true; e.strength += 2; e.block += 12;
    log(c, 'THE BELL CRACKS — it tolls in fury! (+2 Strength, +12 Block)');
    fx.push({ kind: 'status', text: 'ENRAGED!', target: e.uid });
  }
  return dmg;
}

function damagePlayer(run, c, raw, fx, source) {
  let dmg = raw;
  if (source && source.weak > 0) dmg = Math.floor(dmg * 0.75);
  if (c.reflect && dmg > 0 && source) {
    c.reflect = false;
    log(c, `Mirror Ward reflects ${dmg} back at ${source.name}!`);
    fx.push({ kind: 'reflect', amount: dmg, target: source.uid });
    damageEnemy(run, c, source, dmg, fx, true);
    return;
  }
  let blocked = 0;
  if (c.block > 0) { blocked = Math.min(c.block, dmg); c.block -= blocked; dmg -= blocked; }
  run.hp -= dmg;
  fx.push({ kind: 'playerHit', amount: dmg, blocked });
  log(c, `You take ${dmg}${blocked ? ` (${blocked} blocked)` : ''}.`);
  if (c.thorns > 0 && source && source.hp > 0) damageEnemy(run, c, source, c.thorns, fx, true);
  if (run.hp <= 0) { run.hp = 0; c.over = 'lose'; run.over = 'lose'; }
}

// Play hand[index] at target enemy (or null). Returns fx list for animation.
export function playCard(run, c, index, target) {
  const fx = [];
  const card = c.hand[index];
  if (!card) return fx;
  const d = cardDef(card);
  if (d.curse || d.cost > c.energy) return fx;
  c.energy -= d.cost;
  c.hand.splice(index, 1);
  run.cardsPlayed++;
  log(c, `You play ${d.name}.`);
  const alive = () => c.enemies.filter((e) => e.hp > 0);
  if (d.dmg) {
    const targets = d.target === 'all' ? alive() : [target && target.hp > 0 ? target : alive()[0]].filter(Boolean);
    for (const e of targets) {
      let base = d.dmg + c.strength;
      if (d.execute && e.hp < e.maxHp / 2) base *= d.execute;
      for (let h = 0; h < (d.hits || 1); h++) if (e.hp > 0) damageEnemy(run, c, e, base, fx, d.pierce);
      if (d.poison && e.hp > 0) { e.poison += d.poison; fx.push({ kind: 'status', text: `Burn ${e.poison}`, target: e.uid }); }
      if (d.vuln) e.vuln += d.vuln;
    }
  }
  if (d.vuln && !d.dmg && target) target.vuln += d.vuln;
  if (d.weak) alive().forEach((e) => e.weak += d.weak);
  if (d.block) { const b = c.frail > 0 ? Math.floor(d.block * 0.75) : d.block; c.block += b; fx.push({ kind: 'block', amount: b, target: 'player' }); }
  if (d.strength) c.strength += d.strength;
  if (d.plated) c.plated += d.plated;
  if (d.thorns) c.thorns += d.thorns;
  if (d.regen) c.regen += d.regen;
  if (d.frenzy) c.frenzy += d.frenzy;
  if (d.reflect) c.reflect = true;
  if (d.heal) heal(run, d.heal, fx);
  if (d.energy) c.energy += d.energy;
  if (d.draw) drawCards(c, d.draw);
  if (d.type === 'attack' && c.frenzy && !c.frenzyUsed) { c.frenzyUsed = true; drawCards(c, c.frenzy); log(c, 'Battle Frenzy draws.'); }
  if (d.exhaust || d.type === 'power') c.exhaust.push(card); else c.discard.push(card);
  if (alive().length === 0) c.over = 'win';
  return fx;
}

export function endTurn(run, c) {
  const fx = [];
  // discard hand, plated block, then enemies act on their intents
  c.discard.push(...c.hand.splice(0));
  if (c.plated) c.block += c.plated;
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    if (e.poison > 0) {
      e.hp -= e.poison; e.flash = 1;
      fx.push({ kind: 'poison', amount: e.poison, target: e.uid });
      log(c, `${e.name} burns for ${e.poison}.`);
      e.poison = Math.max(0, e.poison - 1);
      if (e.hp <= 0) { run.kills++; log(c, `${e.name} is extinguished!`); continue; }
    }
    e.block = 0;
    const it = e.intent;
    if (it.kind === 'attack') {
      for (let h = 0; h < it.hits; h++) {
        if (run.hp <= 0 || e.hp <= 0) break;
        damagePlayer(run, c, it.amount + e.strength, fx, e);
      }
    } else if (it.kind === 'block') { e.block += it.amount; log(c, `${e.name} gains ${it.amount} Block.`); fx.push({ kind: 'eblock', amount: it.amount, target: e.uid }); }
    else if (it.kind === 'buff') { e.strength += it.amount; log(c, `${e.name} gains ${it.amount} Strength.`); fx.push({ kind: 'status', text: `Str +${it.amount}`, target: e.uid }); }
    else if (it.kind === 'debuff') { c.weak += 1; c.frail += it.amount >= 2 ? 1 : 0; log(c, `${e.name} dims your lantern (Weak${it.amount >= 2 ? ' + Frail' : ''}).`); fx.push({ kind: 'status', text: 'Weak!', target: 'player' }); }
    else if (it.kind === 'charge') { log(c, `${e.name} is charging something terrible…`); fx.push({ kind: 'status', text: 'CHARGING', target: e.uid }); }
    if (e.weak > 0) e.weak--;
    if (e.vuln > 0) e.vuln--;
    rollIntent(run, c, e);
  }
  if (c.weak > 0) c.weak--;
  if (c.frail > 0) c.frail--;
  if (c.enemies.every((e) => e.hp <= 0)) c.over = 'win';
  if (!c.over) startTurn(run, c, fx);
  return fx;
}

export function usePotion(run, c, slot, target) {
  const fx = [];
  const id = run.potions[slot];
  if (!id || !c) return fx;
  run.potions[slot] = null;
  log(c, `You use ${POTIONS[id].name}.`);
  if (id === 'fire' && target) damageEnemy(run, c, target, 20, fx, true);
  if (id === 'block') c.block += 12;
  if (id === 'energy') c.energy += 2;
  if (id === 'heal') heal(run, 15, fx);
  if (id === 'strength') c.strength += 2;
  if (c.enemies.every((e) => e.hp <= 0)) c.over = 'win';
  return fx;
}

// ---- rewards / shop / rest / events ----
export function cardChoices(run, n = 3, rareBoost = 0) {
  const rng = run.rng;
  const pool = Object.keys(CARDS).filter((id) => !['starter', 'curse'].includes(CARDS[id].rarity));
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < 60) {
    const roll = rng.next() + rareBoost;
    const rarity = roll > 0.93 ? 'rare' : roll > 0.62 ? 'uncommon' : 'common';
    const id = rng.pick(pool.filter((p) => CARDS[p].rarity === rarity));
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

export function combatReward(run, kind) {
  const rng = run.rng;
  let gold = kind === 'boss' ? 0 : kind === 'elite' ? rng.int(28, 42) : rng.int(12, 24);
  if (run.relics.includes('goldtooth')) gold = Math.round(gold * 1.25);
  run.gold += gold; run.goldEarned += gold;
  const reward = { gold, cards: cardChoices(run, run.relics.includes('luckycharm') ? 4 : 3, kind === 'elite' ? 0.12 : 0), relic: null, potion: null };
  if (kind === 'elite' || kind === 'boss') reward.relic = randomRelic(run);
  if (rng.chance(0.4)) reward.potion = rng.pick(Object.keys(POTIONS));
  if (run.relics.includes('bloodvial')) heal(run, 2, null);
  return reward;
}

export function randomRelic(run) {
  const pool = Object.keys(RELICS).filter((id) => !run.relics.includes(id));
  return pool.length ? run.rng.pick(pool) : null;
}

export function gainRelic(run, id) {
  if (!id || run.relics.includes(id)) return;
  run.relics.push(id);
  if (id === 'emberheart') { run.maxHp += 12; heal(run, 12, null); }
}

export function shopStock(run) {
  const rng = run.rng;
  const cards = cardChoices(run, 5).map((id) => ({
    id, price: Math.round((CARDS[id].rarity === 'rare' ? 150 : CARDS[id].rarity === 'uncommon' ? 85 : 50) * rng.next() * 0.3 + (CARDS[id].rarity === 'rare' ? 130 : CARDS[id].rarity === 'uncommon' ? 70 : 42)),
    sold: false,
  }));
  return {
    cards,
    relic: randomRelic(run), relicPrice: 160, relicSold: false,
    potion: rng.pick(Object.keys(POTIONS)), potionPrice: 50, potionSold: false,
    removePrice: 75,
  };
}

export function applyEventFx(run, fx) {
  const msgs = [];
  if (fx.heal) msgs.push(`Healed ${heal(run, fx.heal, null)} HP.`);
  if (fx.healPct) msgs.push(`Healed ${heal(run, Math.round(run.maxHp * fx.healPct / 100), null)} HP.`);
  if (fx.hp) { run.hp = Math.max(1, run.hp + fx.hp); msgs.push(`Lost ${-fx.hp} HP.`); }
  if (fx.gold) { run.gold = Math.max(0, run.gold + fx.gold); if (fx.gold > 0) run.goldEarned += fx.gold; msgs.push(`${fx.gold > 0 ? '+' : ''}${fx.gold} gold.`); }
  if (fx.curse) { run.deck.push(mkCard('curse')); msgs.push('Waterlogged added to your deck.'); }
  if (fx.rareCard) { const id = cardChoices(run, 1, 0.5)[0]; run.deck.push(mkCard(id)); msgs.push(`${CARDS[id].name} added to your deck.`); }
  if (fx.relic) { const id = randomRelic(run); gainRelic(run, id); if (id) msgs.push(`Relic: ${RELICS[id].name}.`); }
  if (fx.upgrade) {
    const cands = run.deck.filter((c) => !c.upgraded && CARDS[c.id].up);
    for (let i = 0; i < fx.upgrade && cands.length; i++) { const c = cands.splice(run.rng.int(0, cands.length - 1), 1)[0]; c.upgraded = true; msgs.push(`${CARDS[c.id].name} upgraded.`); }
  }
  if (fx.gamble) {
    if (run.gold >= fx.gamble) { run.gold -= fx.gamble; if (run.rng.chance(0.5)) { run.gold += 120; run.goldEarned += 120; msgs.push('You win! +120 gold.'); } else msgs.push('The sharp smiles. -50 gold.'); }
    else msgs.push('Not enough gold to bet.');
  }
  return msgs;
}

export const pickEvent = (run) => EVENTS[run.rng.int(0, EVENTS.length - 1)];

export function scoreRun(run) {
  const won = run.over === 'win';
  return Math.round(
    (won ? 1000 : 0) + run.floor * 60 + run.kills * 25 + run.deck.length * 8 +
    run.relics.length * 90 + run.gold + run.hp * 4 + run.ascension * 150
  );
}
