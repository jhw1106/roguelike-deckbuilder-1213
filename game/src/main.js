// Emberfall Spire — intent-reading roguelike deckbuilder.
// Climb a branching 15-floor map, read every enemy's declared intent,
// spend Ember on a drafted deck, collect relics and potions, rest, shop,
// brave events and elites, then ring the Drowned Bell. Canvas renderer,
// mouse + keyboard + touch, WebAudio synth, seeded runs, Ascension levels,
// persistent meta-shards. ?shot=title|combat|map|reward builds fixed
// scenes for screenshots; normal play never touches them.
import { CARDS, RELICS, POTIONS, ASCENSIONS } from './data.js';
import {
  makeRng, mkCard, cardDef, newRun, availableNodes, nodeById, startCombat,
  startTurn, playCard, endTurn, usePotion, combatReward, gainRelic,
  shopStock, applyEventFx, pickEvent, scoreRun, heal,
} from './engine.js';
import { sfx, setMuted, isMuted } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let scale = 1, ox = 0, oy = 0;
function resize() {
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  scale = Math.min(innerWidth / W, innerHeight / H);
  ox = (innerWidth - W * scale) / 2; oy = (innerHeight - H * scale) / 2;
}
addEventListener('resize', resize); resize();

if (localStorage.getItem('emberfall-muted') === '1') setMuted(true);
const meta = JSON.parse(localStorage.getItem('emberfall-meta') || '{"shards":0,"wins":0,"runs":0,"bestAsc":0}');
const saveMeta = () => localStorage.setItem('emberfall-meta', JSON.stringify(meta));

const G = {
  screen: 'title', run: null, combat: null, reward: null, shop: null,
  event: null, eventMsg: [], restMode: null, removeMode: false,
  ascension: 0, seed: (Date.now() % 900000) + 1000,
  selectedCard: -1, selectedPotion: -1, hover: null, mouse: { x: 0, y: 0 },
  buttons: [], floaters: [], particles: [], shake: 0, time: 0,
  showDeck: false, message: '', messageAt: 0,
};
const RARITY = { starter: '#9aa7bd', common: '#c8d2e0', uncommon: '#4fc3e8', rare: '#ffc94d', curse: '#7a5fd0' };
const NODE_ICON = { battle: '⚔', elite: '☠', event: '?', shop: '⚖', rest: '♨', boss: '♰' };
const NODE_LABEL = { battle: 'Battle', elite: 'ELITE', event: 'Event', shop: 'Shop', rest: 'Rest', boss: 'BOSS' };

function say(msg) { G.message = msg; G.messageAt = G.time; }
function btn(x, y, w, h, action, opts = {}) { G.buttons.push({ x, y, w, h, action, ...opts }); }
const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(s, x, y, size = 16, color = '#e8ecf4', align = 'left', weight = 600, font = 'Georgia, serif') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(s, x, y, maxW, size, color, lh = 17, align = 'center') {
  ctx.font = `500 ${size}px Georgia, serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) { text(line, x, yy, size, color, align, 500); yy += lh; line = w; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) text(line, x, yy, size, color, align, 500);
  return yy;
}
function panel(x, y, w, h, fill = 'rgba(16,20,38,0.88)', stroke = 'rgba(255,201,77,0.35)') {
  rr(x, y, w, h, 14); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
}
function drawButton(b, label, sub = '', accent = '#ffc94d') {
  const hov = inRect(G.mouse.x, G.mouse.y, b);
  rr(b.x, b.y, b.w, b.h, 12);
  const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  g.addColorStop(0, hov ? '#3a4470' : '#262e52'); g.addColorStop(1, hov ? '#232a4a' : '#171d38');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = hov ? accent : 'rgba(200,210,224,0.4)'; ctx.lineWidth = hov ? 2.5 : 1.5; ctx.stroke();
  text(label, b.x + b.w / 2, b.y + b.h / 2 - (sub ? 11 : 0), 19, hov ? '#fff' : '#e8ecf4', 'center', 700);
  if (sub) text(sub, b.x + b.w / 2, b.y + b.h / 2 + 15, 13, '#aeb9cf', 'center', 500);
}

function background(act = 1) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (act === 1) { g.addColorStop(0, '#0d1533'); g.addColorStop(0.55, '#1b2a52'); g.addColorStop(1, '#0a2e3a'); }
  else { g.addColorStop(0, '#1a0f2e'); g.addColorStop(0.6, '#33204d'); g.addColorStop(1, '#12081f'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // stars + moon
  const rng = makeRng(42);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 130; i++) { const x = rng.next() * W, y = rng.next() * 380, r = rng.next() * 1.6 + 0.4; ctx.globalAlpha = 0.25 + rng.next() * 0.6; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  const mg = ctx.createRadialGradient(1120, 96, 8, 1120, 96, 90);
  mg.addColorStop(0, 'rgba(255,240,200,0.95)'); mg.addColorStop(0.35, 'rgba(255,230,170,0.35)'); mg.addColorStop(1, 'rgba(255,230,170,0)');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(1120, 96, 90, 0, 7); ctx.fill();
  ctx.fillStyle = '#f7ead0'; ctx.beginPath(); ctx.arc(1120, 96, 34, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(210,190,150,0.5)'; ctx.beginPath(); ctx.arc(1108, 86, 7, 0, 7); ctx.arc(1132, 108, 5, 0, 7); ctx.fill();
  // the spire silhouette with lit windows
  ctx.fillStyle = 'rgba(8,10,24,0.85)';
  ctx.beginPath();
  ctx.moveTo(560, 720); ctx.lineTo(600, 300); ctx.lineTo(628, 150); ctx.lineTo(640, 70); ctx.lineTo(652, 150); ctx.lineTo(680, 300); ctx.lineTo(720, 720); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(180, 720); ctx.lineTo(240, 420); ctx.lineTo(300, 720); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(980, 720); ctx.lineTo(1050, 380); ctx.lineTo(1120, 720); ctx.closePath(); ctx.fill();
  const wr = makeRng(7);
  for (let i = 0; i < 46; i++) {
    const y = 140 + wr.next() * 540, spread = 14 + (y - 140) * 0.09;
    const x = 640 + (wr.next() * 2 - 1) * spread;
    ctx.fillStyle = `rgba(255,${180 + wr.int(0, 50)},90,${0.5 + wr.next() * 0.5})`;
    ctx.fillRect(x, y, 5, 8);
  }
  // water + fog
  const wg = ctx.createLinearGradient(0, 600, 0, 720);
  wg.addColorStop(0, 'rgba(20,80,100,0.0)'); wg.addColorStop(1, 'rgba(16,70,95,0.55)');
  ctx.fillStyle = wg; ctx.fillRect(0, 600, W, 120);
  ctx.strokeStyle = 'rgba(150,220,255,0.16)'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    const y = 622 + i * 15;
    for (let x = 0; x <= W; x += 32) ctx.lineTo(x, y + Math.sin(x / 90 + G.time * 1.4 + i) * 3);
    ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const y = 430 + i * 62 + Math.sin(G.time * 0.4 + i * 2) * 8;
    const fg = ctx.createLinearGradient(0, y - 26, 0, y + 26);
    fg.addColorStop(0, 'rgba(180,200,230,0)'); fg.addColorStop(0.5, 'rgba(180,200,230,0.10)'); fg.addColorStop(1, 'rgba(180,200,230,0)');
    ctx.fillStyle = fg; ctx.fillRect(0, y - 26, W, 52);
  }
  // drifting embers
  for (let i = 0; i < 36; i++) {
    const x = (i * 173 + G.time * (12 + i % 5 * 4)) % W;
    const y = 700 - ((i * 97 + G.time * (18 + i % 7 * 5)) % 640);
    ctx.fillStyle = `rgba(255,${150 + (i * 37) % 80},60,${0.35 + 0.3 * Math.sin(G.time * 3 + i)})`;
    ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill();
  }
}

function hud() {
  const run = G.run; if (!run) return;
  ctx.fillStyle = 'rgba(8,10,22,0.92)'; ctx.fillRect(0, 0, W, 54);
  ctx.fillStyle = 'rgba(255,201,77,0.5)'; ctx.fillRect(0, 54, W, 2);
  text('🏮', 30, 28, 24, '#ffc94d', 'center');
  text('EMBERFALL SPIRE', 52, 28, 17, '#ffc94d', 'left', 800);
  // HP bar
  const hpw = 190;
  rr(268, 15, hpw, 24, 8); ctx.fillStyle = '#2a1430'; ctx.fill();
  rr(268, 15, hpw * Math.max(0, run.hp / run.maxHp), 24, 8);
  const hg = ctx.createLinearGradient(268, 0, 268 + hpw, 0);
  hg.addColorStop(0, '#e84a6f'); hg.addColorStop(1, '#ff7a59');
  ctx.fillStyle = hg; ctx.fill();
  text(`♥ ${run.hp} / ${run.maxHp}`, 268 + hpw / 2, 28, 15, '#fff', 'center', 800);
  text(`◆ ${run.gold}`, 500, 28, 18, '#ffd76a', 'left', 800);
  text(`Floor ${Math.min(15, run.floor + 1)} / 15`, 590, 28, 16, '#c8d2e0', 'left', 700);
  if (run.ascension) text(`Ascension ${run.ascension}`, 715, 28, 15, '#ff9d5c', 'left', 700);
  // relics
  run.relics.forEach((id, i) => {
    const x = 830 + i * 34;
    ctx.beginPath(); ctx.arc(x, 27, 15, 0, 7);
    ctx.fillStyle = `hsl(${RELICS[id].hue} 55% 26%)`; ctx.fill();
    ctx.strokeStyle = `hsl(${RELICS[id].hue} 80% 65%)`; ctx.lineWidth = 1.5; ctx.stroke();
    text(RELICS[id].glyph, x, 28, 15, '#fff', 'center');
    btn(x - 15, 12, 30, 30, () => say(`${RELICS[id].name} — ${RELICS[id].text}`), { tip: `${RELICS[id].name}: ${RELICS[id].text}` });
  });
  // potions
  run.potions.forEach((id, i) => {
    const x = 1086 + i * 40;
    rr(x - 16, 11, 32, 32, 9);
    ctx.fillStyle = id ? `hsl(${POTIONS[id].hue} 60% 28%)` : 'rgba(255,255,255,0.06)'; ctx.fill();
    ctx.strokeStyle = G.selectedPotion === i ? '#ffc94d' : 'rgba(200,210,224,0.45)'; ctx.lineWidth = G.selectedPotion === i ? 2.5 : 1.2; ctx.stroke();
    text(id ? POTIONS[id].glyph : '·', x, 28, 16, '#fff', 'center');
    if (id) btn(x - 16, 11, 32, 32, () => clickPotion(i), { tip: `${POTIONS[id].name}: ${POTIONS[id].text} (click to use)` });
  });
  const db = { x: 1212, y: 11, w: 56, h: 32 };
  rr(db.x, db.y, db.w, db.h, 9); ctx.fillStyle = '#262e52'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,77,0.6)'; ctx.stroke();
  text(`🂠 ${run.deck.length}`, db.x + 28, 28, 15, '#fff', 'center', 800);
  btn(db.x, db.y, db.w, db.h, () => { G.showDeck = !G.showDeck; }, { tip: 'View deck (D)' });
}

function cardText(d) {
  return d.text
    .replace('{d}', d.dmg ?? '').replace('{b}', d.block ?? '').replace('{p}', d.poison ?? '')
    .replace('{v}', d.vuln ?? '').replace('{w}', d.weak ?? '').replace('{e}', d.energy ?? '')
    .replace('{s}', d.strength ?? '').replace('{pl}', d.plated ?? '').replace('{t}', d.thorns ?? '')
    .replace('{r}', d.regen ?? '').replace('{h}', d.heal ?? '').replace('{dr}', d.draw ?? '')
    .replace('{f}', d.frenzy ?? '');
}

function drawCard(card, x, y, w, h, opts = {}) {
  const d = cardDef(card);
  const hov = opts.hover, dim = opts.dim;
  ctx.save();
  if (opts.angle) { ctx.translate(x + w / 2, y + h); ctx.rotate(opts.angle); ctx.translate(-w / 2, -h); x = 0; y = 0; }
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = hov ? 22 : 10; ctx.shadowOffsetY = hov ? 8 : 4;
  rr(x, y, w, h, 13);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, `hsl(${d.hue} 42% ${dim ? 16 : 27}%)`);
  g.addColorStop(0.45, `hsl(${d.hue} 38% ${dim ? 12 : 19}%)`);
  g.addColorStop(1, '#10142a');
  ctx.fillStyle = g; ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = opts.selected ? '#fff' : RARITY[d.rarity];
  ctx.lineWidth = opts.selected ? 3.5 : hov ? 3 : 2; ctx.stroke();
  rr(x + 5, y + 5, w - 10, h - 10, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1; ctx.stroke();
  // cost orb
  ctx.beginPath(); ctx.arc(x + 21, y + 21, 16, 0, 7);
  const cg = ctx.createRadialGradient(x + 16, y + 15, 3, x + 21, y + 21, 17);
  cg.addColorStop(0, '#ffe9a8'); cg.addColorStop(0.55, '#ff9d2e'); cg.addColorStop(1, '#c24e12');
  ctx.fillStyle = d.curse ? '#4a3a75' : cg; ctx.fill();
  ctx.strokeStyle = '#fff2cf'; ctx.lineWidth = 1.6; ctx.stroke();
  text(d.curse ? '✕' : String(d.cost), x + 21, y + 22, 19, '#fff', 'center', 900);
  text(d.name, x + 42, y + 21, w > 170 ? 16.5 : 13.5, '#fff', 'left', 800);
  // art window
  const ax = x + 11, ay = y + 42, aw = w - 22, ah = h * 0.36;
  rr(ax, ay, aw, ah, 9);
  const ag = ctx.createRadialGradient(ax + aw / 2, ay + ah / 2, 6, ax + aw / 2, ay + ah / 2, aw * 0.75);
  ag.addColorStop(0, `hsl(${d.hue} 85% 62%)`); ag.addColorStop(0.55, `hsl(${d.hue} 65% 36%)`); ag.addColorStop(1, `hsl(${d.hue} 55% 16%)`);
  ctx.fillStyle = ag; ctx.fill();
  ctx.save(); rr(ax, ay, aw, ah, 9); ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(ax + aw / 2, ay + ah / 2, 14 + i * 15, 0, 7); ctx.stroke(); }
  const sr = makeRng(d.hue * 31 + d.name.length);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.arc(ax + sr.next() * aw, ay + sr.next() * ah, 1.3, 0, 7); ctx.fill(); }
  text(d.glyph, ax + aw / 2, ay + ah / 2 + 2, ah * 0.62, 'rgba(255,255,255,0.96)', 'center', 400);
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; rr(ax, ay, aw, ah, 9); ctx.stroke();
  // type ribbon
  const ty = ay + ah + 13;
  rr(x + w / 2 - 46, ty - 10, 92, 20, 10);
  ctx.fillStyle = d.type === 'attack' ? '#8c2b2b' : d.type === 'power' ? '#5b3a8c' : '#27567a'; ctx.fill();
  text(`${d.type.toUpperCase()} · ${d.rarity}`, x + w / 2, ty + 1, 11, '#fff', 'center', 800, 'Verdana, sans-serif');
  wrap(cardText(d), x + w / 2, ty + 26, w - 22, w > 150 ? 14.5 : 13, dim ? '#8d97ad' : '#eef2fa', 17);
  if (card.upgraded) text('★ UPGRADED', x + w / 2, y + h - 13, 11, '#ffc94d', 'center', 800, 'Verdana, sans-serif');
  if (opts.price !== undefined) {
    rr(x + w / 2 - 42, y + h + 6, 84, 28, 9);
    ctx.fillStyle = opts.afford ? '#3a2c10' : '#33141c'; ctx.fill();
    ctx.strokeStyle = opts.afford ? '#ffc94d' : '#e84a6f'; ctx.stroke();
    text(`◆ ${opts.price}`, x + w / 2, y + h + 21, 16, opts.afford ? '#ffd76a' : '#ff8fa8', 'center', 800);
  }
  ctx.restore();
}

// ---------- character art ----------
function drawPlayer(x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const bob = Math.sin(G.time * 2.2) * 4;
  ctx.translate(0, bob);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 118 - bob, 62, 14, 0, 0, 7); ctx.fill();
  // cloak
  const cg = ctx.createLinearGradient(0, -90, 0, 115);
  cg.addColorStop(0, '#31517d'); cg.addColorStop(1, '#16263f');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.moveTo(0, -92);
  ctx.bezierCurveTo(52, -70, 58, 30, 70, 112); ctx.lineTo(-70, 112);
  ctx.bezierCurveTo(-58, 30, -52, -70, 0, -92); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,77,0.75)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-58, 96); ctx.quadraticCurveTo(0, 116, 58, 96); ctx.stroke();
  // hood + face
  ctx.fillStyle = '#223d63'; ctx.beginPath(); ctx.arc(0, -72, 40, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(0, -66, 27, 0, 7); ctx.fill();
  ctx.fillStyle = '#2c2118'; ctx.beginPath(); ctx.arc(0, -84, 27, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#20242e';
  ctx.beginPath(); ctx.arc(-10, -66, 3.4, 0, 7); ctx.arc(10, -66, 3.4, 0, 7); ctx.fill();
  ctx.strokeStyle = '#a86a4a'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, -56, 8, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.fillStyle = 'rgba(255,140,120,0.55)';
  ctx.beginPath(); ctx.arc(-17, -57, 6, 0, 7); ctx.arc(17, -57, 6, 0, 7); ctx.fill();
  // scarf + belt + satchel
  ctx.fillStyle = '#e84a6f'; rr(-30, -40, 60, 17, 8); ctx.fill();
  ctx.fillStyle = '#c93757'; rr(14, -30, 17, 46, 7); ctx.fill();
  ctx.fillStyle = '#5a3d22'; rr(-44, 34, 88, 15, 6); ctx.fill();
  ctx.fillStyle = '#ffc94d'; rr(-11, 36, 22, 12, 3); ctx.fill();
  ctx.fillStyle = '#7a5230'; rr(-66, 52, 34, 40, 8); ctx.fill();
  ctx.fillStyle = '#ffc94d'; ctx.beginPath(); ctx.arc(-49, 66, 5, 0, 7); ctx.fill();
  // arm + lantern staff
  ctx.strokeStyle = '#223d63'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(34, -18); ctx.quadraticCurveTo(74, 2, 84, -34); ctx.stroke();
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(84, 96); ctx.lineTo(84, -88); ctx.stroke();
  const lg = ctx.createRadialGradient(84, -104, 4, 84, -104, 62);
  lg.addColorStop(0, 'rgba(255,220,140,0.95)'); lg.addColorStop(0.4, 'rgba(255,170,60,0.4)'); lg.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(84, -104, 62, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a2c18'; rr(68, -126, 32, 42, 8); ctx.fill();
  ctx.fillStyle = '#ffd76a'; rr(73, -120, 22, 30, 6); ctx.fill();
  ctx.fillStyle = '#ff9d2e'; ctx.beginPath(); ctx.ellipse(84, -104, 6, 10 + Math.sin(G.time * 9) * 2, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function drawEnemy(e, x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const bob = Math.sin(G.time * 2 + e.uid) * 5;
  ctx.translate(e.shake > 0 ? (Math.random() - 0.5) * 10 * e.shake : 0, bob);
  ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.beginPath(); ctx.ellipse(0, 96 - bob, 66, 14, 0, 0, 7); ctx.fill();
  const hue = e.hue;
  const body = `hsl(${hue} 45% 34%)`, dark = `hsl(${hue} 50% 20%)`, lite = `hsl(${hue} 75% 62%)`;
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  const eye = (ex, ey, r = 5, col = '#ffe27a') => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ex, ey, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#1a1024'; ctx.beginPath(); ctx.arc(ex, ey, r * 0.45, 0, 7); ctx.fill();
  };
  if (e.shape === 'moth') {
    for (const dir of [-1, 1]) {
      const flap = Math.sin(G.time * 10 + e.uid) * 0.35;
      ctx.save(); ctx.scale(dir, 1); ctx.rotate(flap * 0.4);
      ctx.fillStyle = `hsla(${hue} 70% 55% / 0.85)`;
      ctx.beginPath(); ctx.ellipse(58, -34, 58, 34, -0.5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(48, 22, 44, 26, 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,0.8)';
      ctx.beginPath(); ctx.arc(74, -44, 10, 0, 7); ctx.arc(58, 26, 7, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, 30, 58, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = lite; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(0, -18 + i * 24, 24 - i * 3, 7, 0, 0, 7); ctx.fill(); }
    eye(-12, -44, 7); eye(12, -44, 7);
    ctx.strokeStyle = dark; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-8, -58); ctx.quadraticCurveTo(-30, -88, -44, -84); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -58); ctx.quadraticCurveTo(30, -88, 44, -84); ctx.stroke();
  } else if (e.shape === 'eel' || e.shape === 'hydra') {
    const heads = e.shape === 'hydra' ? 3 : 1;
    ctx.strokeStyle = body; ctx.lineWidth = 30; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-64, 78);
    ctx.bezierCurveTo(-20, 30, 40, 66, 30, 6); ctx.bezierCurveTo(24, -34, -6, -44, 6, -72); ctx.stroke();
    ctx.strokeStyle = lite; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(-58, 70); ctx.bezierCurveTo(-16, 26, 34, 58, 26, 4); ctx.stroke();
    for (let i = 0; i < heads; i++) {
      const hx = (i - (heads - 1) / 2) * 52 + 4, hy = -78 - (i === 1 ? 18 : 0);
      if (heads > 1) { ctx.strokeStyle = body; ctx.lineWidth = 19; ctx.beginPath(); ctx.moveTo(6, -30); ctx.quadraticCurveTo(hx, -56, hx, hy + 16); ctx.stroke(); }
      ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(hx, hy, 27, 22, 0, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = lite; ctx.beginPath(); ctx.moveTo(hx - 8, hy - 20); ctx.lineTo(hx + 2, hy - 40); ctx.lineTo(hx + 12, hy - 19); ctx.closePath(); ctx.fill();
      eye(hx - 10, hy - 4, 5.5); eye(hx + 11, hy - 4, 5.5);
      ctx.fillStyle = '#fff';
      for (let tI = 0; tI < 4; tI++) { ctx.beginPath(); ctx.moveTo(hx - 14 + tI * 9, hy + 12); ctx.lineTo(hx - 10 + tI * 9, hy + 21); ctx.lineTo(hx - 6 + tI * 9, hy + 12); ctx.fill(); }
      if (e.shape === 'hydra') { ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(hx, hy - 46, 6, 0, 7); ctx.fill(); }
    }
  } else if (e.shape === 'bell') {
    const swing = Math.sin(G.time * 1.6) * 0.07;
    ctx.rotate(swing);
    ctx.strokeStyle = '#4a3a6b'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(0, -170); ctx.lineTo(0, -96); ctx.stroke();
    const bg2 = ctx.createLinearGradient(-90, 0, 90, 0);
    bg2.addColorStop(0, '#3d2f63'); bg2.addColorStop(0.5, '#7a63b8'); bg2.addColorStop(1, '#2c2149');
    ctx.fillStyle = bg2;
    ctx.beginPath(); ctx.moveTo(-34, -96);
    ctx.bezierCurveTo(-78, -60, -84, 30, -102, 78); ctx.lineTo(102, 78);
    ctx.bezierCurveTo(84, 30, 78, -60, 34, -96); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#241a40'; rr(-108, 72, 216, 24, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,150,0.65)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -6, 52, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -6, 38, 0, 7); ctx.stroke();
    eye(-24, -18, 9, '#ff5c7a'); eye(24, -18, 9, '#ff5c7a');
    ctx.fillStyle = '#160f2c'; ctx.beginPath(); ctx.ellipse(0, 34, 26, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-20 + i * 10, 24); ctx.lineTo(-15 + i * 10, 38); ctx.lineTo(-10 + i * 10, 24); ctx.fill(); }
    ctx.fillStyle = '#c9a84c'; ctx.beginPath(); ctx.arc(0, 112, 19, 0, 7); ctx.fill();
    for (const dir of [-1, 1]) {
      ctx.strokeStyle = '#5a4890'; ctx.lineWidth = 15; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(dir * 78, -10); ctx.quadraticCurveTo(dir * 128, 26, dir * 116, 76); ctx.stroke();
      ctx.fillStyle = '#7a63b8'; ctx.beginPath(); ctx.arc(dir * 116, 82, 15, 0, 7); ctx.fill();
    }
  } else {
    // humanoid-ish shapes: imp, wraith, golem, cultist, spider, knight
    if (e.shape === 'spider') {
      ctx.strokeStyle = dark; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (const dir of [-1, 1]) for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(dir * 26, -6 + i * 12);
        ctx.quadraticCurveTo(dir * 86, -44 + i * 26, dir * 96, 30 + i * 20); ctx.stroke();
      }
      ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 16, 46, 40, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = lite; ctx.beginPath(); ctx.ellipse(0, 8, 26, 20, 0, 0, 7); ctx.fill();
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, -38, 27, 0, 7); ctx.fill(); ctx.stroke();
      eye(-13, -42, 6, '#ff5c7a'); eye(13, -42, 6, '#ff5c7a'); eye(-24, -30, 4, '#ff5c7a'); eye(24, -30, 4, '#ff5c7a');
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-12, -20); ctx.lineTo(-7, -4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12, -20); ctx.lineTo(7, -4); ctx.stroke();
    } else {
      const robe = e.shape === 'wraith' || e.shape === 'cultist';
      const cg = ctx.createLinearGradient(0, -90, 0, 100);
      cg.addColorStop(0, `hsl(${hue} 48% 42%)`); cg.addColorStop(1, dark);
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.moveTo(0, -88);
      ctx.bezierCurveTo(48, -66, 54, 20, robe ? 62 : 52, 96);
      if (robe) { for (let i = 0; i < 5; i++) ctx.lineTo(40 - i * 20, 82 + (i % 2) * 16); }
      ctx.lineTo(-(robe ? 62 : 52), 96);
      ctx.bezierCurveTo(-54, 20, -48, -66, 0, -88); ctx.fill(); ctx.stroke();
      if (e.shape === 'golem' || e.shape === 'knight') {
        ctx.fillStyle = `hsl(${hue} 38% 52%)`;
        rr(-46, -34, 92, 58, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = lite; ctx.beginPath(); ctx.arc(0, -6, 15, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(0, -6, 8, 0, 7); ctx.fill();
        for (const dir of [-1, 1]) {
          ctx.fillStyle = `hsl(${hue} 40% 46%)`;
          ctx.beginPath(); ctx.arc(dir * 56, -44, 24, 0, 7); ctx.fill(); ctx.stroke();
          rr(dir > 0 ? 52 : -82, -28, 30, 76, 13); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(dir * 67, 56, 17, 0, 7); ctx.fill();
        }
        if (e.shape === 'knight') {
          ctx.strokeStyle = '#cfd8e6'; ctx.lineWidth = 7; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(70, 44); ctx.lineTo(112, -52); ctx.stroke();
          ctx.fillStyle = '#e84a6f'; ctx.beginPath(); ctx.moveTo(0, -116); ctx.quadraticCurveTo(30, -96, 18, -72); ctx.quadraticCurveTo(4, -90, 0, -116); ctx.fill();
        }
      } else {
        for (const dir of [-1, 1]) {
          ctx.strokeStyle = body; ctx.lineWidth = 15; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(dir * 36, -24);
          ctx.quadraticCurveTo(dir * 72, 6 + Math.sin(G.time * 3 + dir) * 8, dir * 66, 44); ctx.stroke();
          ctx.fillStyle = lite; ctx.beginPath(); ctx.arc(dir * 66, 48, 10, 0, 7); ctx.fill();
        }
        if (e.shape === 'imp') {
          ctx.fillStyle = '#ffd76a';
          for (const dir of [-1, 1]) { ctx.beginPath(); ctx.moveTo(dir * 16, -84); ctx.quadraticCurveTo(dir * 44, -118, dir * 52, -92); ctx.quadraticCurveTo(dir * 30, -84, dir * 24, -70); ctx.fill(); }
          ctx.fillStyle = lite; ctx.beginPath(); ctx.ellipse(0, 22, 26, 34, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = dark; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(40, 70); ctx.quadraticCurveTo(88, 88, 92, 40); ctx.stroke();
          ctx.fillStyle = '#ff7a3c'; ctx.beginPath(); ctx.moveTo(92, 22); ctx.lineTo(104, 46); ctx.lineTo(82, 46); ctx.closePath(); ctx.fill();
        }
        if (e.shape === 'cultist') {
          ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(0, 6, 13, 0, 7); ctx.fill();
          text('♰', 0, 7, 17, '#5b3a8c', 'center', 900);
          ctx.strokeStyle = '#c9a84c'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(-66, 44); ctx.lineTo(-66, -56); ctx.stroke();
          ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(-66, -66, 9, 0, 7); ctx.fill();
        }
      }
      // head
      ctx.fillStyle = e.shape === 'wraith' ? 'rgba(210,225,255,0.92)' : body;
      ctx.beginPath(); ctx.arc(0, -66, 31, 0, 7); ctx.fill(); ctx.stroke();
      if (e.shape === 'knight' || e.shape === 'golem') {
        ctx.fillStyle = `hsl(${hue} 30% 58%)`; rr(-31, -92, 62, 30, 12); ctx.fill();
        ctx.fillStyle = '#141a2c'; rr(-22, -74, 44, 9, 4); ctx.fill();
        eye(-11, -70, 4.5); eye(11, -70, 4.5);
      } else {
        eye(-11, -70, 6, e.shape === 'wraith' ? '#7ad0ff' : '#ffe27a');
        eye(11, -70, 6, e.shape === 'wraith' ? '#7ad0ff' : '#ffe27a');
        ctx.strokeStyle = 'rgba(10,8,20,0.8)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, -52, 10, 0.15, Math.PI - 0.15); ctx.stroke();
        if (e.shape === 'imp') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-8, -50); ctx.lineTo(-4, -40); ctx.lineTo(0, -50); ctx.fill(); }
      }
    }
  }
  if (e.flash > 0) {
    ctx.globalAlpha = e.flash * 0.55;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, -10, 74, 104, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function statusPills(x, y, list) {
  let cx = x;
  for (const [label, col] of list) {
    ctx.font = '700 13px Verdana, sans-serif';
    const w = ctx.measureText(label).width + 18;
    rr(cx, y - 12, w, 24, 12);
    ctx.fillStyle = 'rgba(10,12,26,0.88)'; ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.stroke();
    text(label, cx + w / 2, y + 1, 13, col, 'center', 700, 'Verdana, sans-serif');
    cx += w + 6;
  }
  return cx;
}

function intentLabel(e, c) {
  const it = e.intent;
  if (!it) return ['…', '#aeb9cf'];
  if (it.kind === 'attack') {
    let dmg = it.amount + e.strength;
    if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
    return [`ATK ${dmg}${it.hits > 1 ? ` x${it.hits}` : ''}`, '#ff8fa8'];
  }
  if (it.kind === 'block') return [`⛨ Block ${it.amount}`, '#7ad0ff'];
  if (it.kind === 'buff') return [`▲ Str +${it.amount}`, '#ffc94d'];
  if (it.kind === 'debuff') return ['≋ Debuff', '#c9a8ff'];
  if (it.kind === 'charge') return ['‼ CHARGING', '#ff5c5c'];
  return [it.kind, '#fff'];
}

// ---------- screens ----------
function drawTitle() {
  background(1);
  drawPlayer(212, 428, 1.25);
  // a looming bell silhouette right
  drawEnemy({ shape: 'bell', hue: 260, uid: 99, flash: 0, shake: 0 }, 1096, 330, 0.92);
  text('EMBERFALL', 640, 128, 86, '#fff3d6', 'center', 900);
  text('S P I R E', 640, 196, 54, '#ffc94d', 'center', 900);
  text('— the intent-reading roguelike deckbuilder —', 640, 242, 21, '#c8d2e0', 'center', 600);
  wrap('Climb 15 branching floors. Every enemy declares its intent before it acts — ' +
    'spend your Ember, draft a deck, gather relics, and ring the Drowned Bell.',
    640, 282, 620, 17, '#aeb9cf', 23);
  panel(392, 330, 496, 196);
  text('ASCENSION', 640, 360, 15, '#ffc94d', 'center', 800, 'Verdana, sans-serif');
  const minus = { x: 452, y: 380, w: 52, h: 52 }, plus = { x: 776, y: 380, w: 52, h: 52 };
  drawButton(minus, '−'); drawButton(plus, '+');
  btn(minus.x, minus.y, minus.w, minus.h, () => { G.ascension = Math.max(0, G.ascension - 1); sfx.click(); });
  btn(plus.x, plus.y, plus.w, plus.h, () => { G.ascension = Math.min(7, G.ascension + 1); sfx.click(); });
  text(String(G.ascension), 640, 400, 44, '#fff', 'center', 900);
  text(ASCENSIONS[G.ascension], 640, 440, 16, '#ff9d5c', 'center', 700);
  const save = loadSave();
  if (save && !save.over) {
    const cont = { x: 420, y: 458, w: 212, h: 56 }, start = { x: 648, y: 458, w: 212, h: 56 };
    drawButton(cont, '↻ CONTINUE', `floor ${save.floor + 1} · HP ${save.hp}/${save.maxHp} · ${save.deck.length} cards`);
    btn(cont.x, cont.y, cont.w, cont.h, () => continueRun());
    drawButton(start, '▶ NEW RUN', `seed ${G.seed}`);
    btn(start.x, start.y, start.w, start.h, () => startRun());
  } else {
    const start = { x: 492, y: 458, w: 296, h: 56 };
    drawButton(start, '▶  BEGIN THE CLIMB', `seed ${G.seed} · 15 floors · 1 bell`);
    btn(start.x, start.y, start.w, start.h, () => startRun());
  }
  text(`Meta-shards ◆ ${meta.shards}   ·   Runs ${meta.runs}   ·   Bells rung ${meta.wins}   ·   Best Ascension ${meta.bestAsc}`,
    640, 556, 16, '#aeb9cf', 'center', 600);
  panel(300, 584, 680, 104, 'rgba(10,13,28,0.82)');
  text('HOW TO PLAY', 640, 608, 14, '#ffc94d', 'center', 800, 'Verdana, sans-serif');
  wrap('Click a card to play it (keys 1–9), click an enemy to target. E / Space ends your turn. ' +
    'Block expires each turn; Vulnerable, Weak, Burn and Strength stack. Draft 1 of 3 cards after every fight, ' +
    'take relics from elites, rest or upgrade, shop, and choose your path on the map. D views your deck, M mutes.',
    640, 636, 640, 14.5, '#c8d2e0', 20);
}

function layoutMap(run) {
  for (const row of run.map) for (const n of row) {
    n.x = 640 + (n.col - (n.cols - 1) / 2) * 196;
    n.y = 664 - n.floor * 34.5;
  }
}
function drawMap() {
  background(G.run.floor >= 8 ? 2 : 1);
  hud();
  const run = G.run;
  layoutMap(run);
  text('CHOOSE YOUR PATH', 640, 84, 30, '#fff3d6', 'center', 900);
  text(run.node ? `Floor ${run.floor + 1} cleared — the spire narrows above.` : 'Every route ends at the bell. Elites guard relics; rests mend or sharpen.',
    640, 114, 16, '#aeb9cf', 'center', 500);
  const avail = availableNodes(run).map((n) => n.id);
  // edges
  for (const row of run.map) for (const n of row) for (const nid of n.next) {
    const t = nodeById(run, nid);
    const active = avail.includes(nid) && (run.node === n.id || !run.node);
    ctx.strokeStyle = n.done && t.done ? 'rgba(255,201,77,0.75)' : active ? 'rgba(255,201,77,0.9)' : 'rgba(160,175,205,0.28)';
    ctx.lineWidth = active ? 3 : 2;
    ctx.setLineDash(active ? [7, 6] : []);
    ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(t.x, t.y); ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const row of run.map) for (const n of row) {
    const isAvail = avail.includes(n.id);
    const r = n.kind === 'boss' ? 27 : n.kind === 'elite' ? 22 : 19;
    const pulse = isAvail ? 1 + Math.sin(G.time * 4) * 0.12 : 1;
    if (isAvail) {
      ctx.beginPath(); ctx.arc(n.x, n.y, r * pulse + 9, 0, 7);
      ctx.fillStyle = 'rgba(255,201,77,0.20)'; ctx.fill();
    }
    ctx.beginPath(); ctx.arc(n.x, n.y, r * pulse, 0, 7);
    const cols = { battle: '#3a4a7d', elite: '#8c2b3a', event: '#5b3a8c', shop: '#8a6a1f', rest: '#2b6b4f', boss: '#4a2b6b' };
    ctx.fillStyle = n.done ? '#232a44' : cols[n.kind]; ctx.fill();
    ctx.strokeStyle = isAvail ? '#ffc94d' : n.done ? 'rgba(255,201,77,0.55)' : 'rgba(200,210,224,0.5)';
    ctx.lineWidth = isAvail ? 3 : 1.6; ctx.stroke();
    text(n.done ? '✓' : NODE_ICON[n.kind], n.x, n.y + 1, r * 0.95, n.done ? '#ffc94d' : '#fff', 'center', 800);
    if (isAvail || n.kind === 'boss' || n.kind === 'elite') {
      text(NODE_LABEL[n.kind], n.x, n.y - r - 13, 13, isAvail ? '#ffd76a' : '#aeb9cf', 'center', 800, 'Verdana, sans-serif');
    }
    if (isAvail) btn(n.x - r - 6, n.y - r - 6, (r + 6) * 2, (r + 6) * 2, () => enterNode(n),
      { tip: `${NODE_LABEL[n.kind]} — floor ${n.floor + 1}` });
  }
  // legend
  panel(28, 150, 196, 238, 'rgba(10,13,28,0.85)');
  text('LEGEND', 126, 176, 14, '#ffc94d', 'center', 800, 'Verdana, sans-serif');
  Object.keys(NODE_ICON).forEach((k, i) => {
    text(NODE_ICON[k], 62, 210 + i * 30, 19, '#fff', 'center', 800);
    text(NODE_LABEL[k] + (k === 'elite' ? ' (relic!)' : k === 'rest' ? ' (heal/upgrade)' : k === 'shop' ? ' (cards/relic)' : ''),
      88, 210 + i * 30, 14.5, '#c8d2e0', 'left', 600);
  });
  panel(1056, 150, 196, 186, 'rgba(10,13,28,0.85)');
  text('YOUR DECK', 1154, 176, 14, '#ffc94d', 'center', 800, 'Verdana, sans-serif');
  const counts = {};
  for (const c of run.deck) counts[CARDS[c.id].type] = (counts[CARDS[c.id].type] || 0) + 1;
  text(`🂠 ${run.deck.length} cards`, 1154, 206, 17, '#fff', 'center', 700);
  text(`⚔ ${counts.attack || 0} attacks`, 1154, 234, 15, '#ff8fa8', 'center', 600);
  text(`⛨ ${counts.skill || 0} skills`, 1154, 260, 15, '#7ad0ff', 'center', 600);
  text(`♜ ${counts.power || 0} powers`, 1154, 286, 15, '#c9a8ff', 'center', 600);
  text(`Relics ${run.relics.length} · ◆ ${run.gold}`, 1154, 312, 14, '#ffd76a', 'center', 600);
}

function enemyPositions(c) {
  const alive = c.enemies;
  const base = alive.length === 1 ? [930] : alive.length === 2 ? [800, 1060] : [720, 930, 1140];
  alive.forEach((e, i) => { e.x = base[i]; e.y = e.id === 'boss' ? 300 : 316; });
}
function drawCombat() {
  const run = G.run, c = G.combat;
  background(run.floor >= 8 || c.kind === 'boss' ? 2 : 1);
  hud();
  enemyPositions(c);
  // floor plate
  ctx.fillStyle = 'rgba(10,12,26,0.55)';
  ctx.beginPath(); ctx.ellipse(640, 452, 600, 44, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,77,0.25)'; ctx.lineWidth = 2; ctx.stroke();
  text(c.kind === 'boss' ? '♰  THE DROWNED BELL  ♰' : c.kind === 'elite' ? '☠  ELITE — a relic awaits  ☠' : `Floor ${run.floor + 1} — turn ${c.turn}`,
    640, 80, 20, c.kind === 'boss' ? '#ff8fa8' : '#fff3d6', 'center', 900);
  // combat log
  panel(18, 96, 308, 148, 'rgba(8,10,22,0.78)');
  text('COMBAT LOG', 34, 114, 12, '#ffc94d', 'left', 800, 'Verdana, sans-serif');
  c.log.slice(-6).forEach((l, i) => text(l.length > 44 ? l.slice(0, 44) + '…' : l, 34, 138 + i * 18, 13, i === Math.min(5, c.log.length - 1) ? '#fff' : '#93a0ba', 'left', 500, 'Verdana, sans-serif'));
  // player
  drawPlayer(300, 322, 1.08);
  // player status plate
  panel(168, 448, 264, 58, 'rgba(8,10,22,0.88)');
  text('Lantern Keeper', 300, 464, 16, '#fff', 'center', 800);
  const pStats = [];
  if (c.block) pStats.push([`⛨ ${c.block}`, '#7ad0ff']);
  if (c.strength) pStats.push([`▲ Str ${c.strength}`, '#ffc94d']);
  if (c.thorns) pStats.push([`✜ Thorns ${c.thorns}`, '#8fe388']);
  if (c.plated) pStats.push([`▦ Plated ${c.plated}`, '#aeb9cf']);
  if (c.regen) pStats.push([`♥ Regen ${c.regen}`, '#ff8fa8']);
  if (c.weak) pStats.push([`≋ Weak ${c.weak}`, '#c9a8ff']);
  if (c.frail) pStats.push([`◇ Frail ${c.frail}`, '#c9a8ff']);
  if (c.reflect) pStats.push(['◇ Mirror', '#7ae8d8']);
  if (pStats.length) {
    ctx.font = '700 13px Verdana, sans-serif';
    const total = pStats.reduce((s, [l]) => s + ctx.measureText(l).width + 24, 0);
    statusPills(300 - total / 2, 490, pStats);
  } else text('no statuses', 300, 490, 13, '#66738f', 'center', 500);
  // enemies
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    const targeting = (G.selectedCard >= 0 || G.selectedPotion >= 0);
    if (targeting) {
      ctx.beginPath(); ctx.arc(e.x, e.y - 20, 104 + Math.sin(G.time * 5) * 5, 0, 7);
      ctx.strokeStyle = 'rgba(255,92,124,0.85)'; ctx.lineWidth = 3; ctx.setLineDash([9, 7]); ctx.stroke(); ctx.setLineDash([]);
      text('TARGET', e.x, e.y - 140, 14, '#ff8fa8', 'center', 900, 'Verdana, sans-serif');
    }
    drawEnemy(e, e.x, e.y, e.id === 'boss' ? 1.12 : c.enemies.length === 3 ? 0.86 : 1);
    // intent bubble
    const [il, ic] = intentLabel(e, c);
    ctx.font = '800 16px Verdana, sans-serif';
    const iw = ctx.measureText(il).width + 34;
    const iy = e.y - (e.id === 'boss' ? 218 : 148);
    rr(e.x - iw / 2, iy - 19, iw, 38, 19);
    ctx.fillStyle = 'rgba(8,10,22,0.92)'; ctx.fill();
    ctx.strokeStyle = ic; ctx.lineWidth = 2; ctx.stroke();
    text(il, e.x, iy + 1, 16, ic, 'center', 800, 'Verdana, sans-serif');
    text('intent', e.x, iy - 30, 11, '#93a0ba', 'center', 700, 'Verdana, sans-serif');
    // name + hp
    text(e.name, e.x, e.y + 108, 17, '#fff', 'center', 800);
    const bw = 196;
    rr(e.x - bw / 2, e.y + 120, bw, 20, 8); ctx.fillStyle = '#2a1430'; ctx.fill();
    rr(e.x - bw / 2, e.y + 120, bw * Math.max(0, e.hp / e.maxHp), 20, 8);
    ctx.fillStyle = e.hp / e.maxHp > 0.35 ? '#e84a6f' : '#ff5c3c'; ctx.fill();
    text(`${Math.max(0, e.hp)} / ${e.maxHp}${e.block ? `   ⛨${e.block}` : ''}`, e.x, e.y + 131, 13.5, '#fff', 'center', 800, 'Verdana, sans-serif');
    const eStats = [];
    if (e.strength) eStats.push([`▲ ${e.strength}`, '#ffc94d']);
    if (e.vuln) eStats.push([`◎ Vuln ${e.vuln}`, '#ff9d5c']);
    if (e.weak) eStats.push([`≋ Weak ${e.weak}`, '#7ad0ff']);
    if (e.poison) eStats.push([`🔥 Burn ${e.poison}`, '#8fe388']);
    if (eStats.length) {
      ctx.font = '700 13px Verdana, sans-serif';
      const total = eStats.reduce((s, [l]) => s + ctx.measureText(l).width + 24, 0);
      statusPills(e.x - total / 2, e.y + 158, eStats);
    }
    btn(e.x - 96, e.y - 128, 192, 250, () => clickEnemy(e), { enemy: e.uid, tip: `${e.name} — intent: ${il}` });
  }
  // energy orb
  const ex = 86, ey = 612;
  const eg = ctx.createRadialGradient(ex - 12, ey - 14, 6, ex, ey, 52);
  eg.addColorStop(0, '#fff0bc'); eg.addColorStop(0.5, '#ff9d2e'); eg.addColorStop(1, '#b23c0e');
  ctx.beginPath(); ctx.arc(ex, ey, 48, 0, 7); ctx.fillStyle = eg; ctx.fill();
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3; ctx.stroke();
  text(`${c.energy}/${c.maxEnergy}`, ex, ey - 4, 27, '#fff', 'center', 900);
  text('EMBER', ex, ey + 22, 12, '#fff3d6', 'center', 800, 'Verdana, sans-serif');
  for (let i = 0; i < c.maxEnergy; i++) {
    ctx.beginPath(); ctx.arc(ex - (c.maxEnergy - 1) * 13 + i * 26, ey + 62, 8, 0, 7);
    ctx.fillStyle = i < c.energy ? '#ffb13c' : 'rgba(255,255,255,0.18)'; ctx.fill();
  }
  // piles
  const pile = (x, label, n, col) => {
    rr(x, 600, 62, 86, 9); ctx.fillStyle = '#1c2447'; ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    text('🂠', x + 31, 632, 30, col, 'center');
    text(String(n), x + 31, 662, 17, '#fff', 'center', 800);
    text(label, x + 31, 696, 11, '#93a0ba', 'center', 700, 'Verdana, sans-serif');
  };
  pile(150, 'DRAW', c.drawPile.length, '#7ad0ff');
  pile(1072, 'DISCARD', c.discard.length, '#aeb9cf');
  if (c.exhaust.length) pile(1146, 'EXHAUST', c.exhaust.length, '#c9a8ff');
  // end turn
  const et = { x: 1092, y: 516, w: 164, h: 58 };
  drawButton(et, 'END TURN', 'E / Space · enemies act', '#ff8fa8');
  btn(et.x, et.y, et.w, et.h, () => doEndTurn());
  if (G.selectedCard >= 0) text('Choose a target enemy — Esc to cancel', 640, 488, 18, '#ff8fa8', 'center', 800);
  if (G.selectedPotion >= 0) text('Choose a target for the potion — Esc to cancel', 640, 488, 18, '#ff8fa8', 'center', 800);
  // hand
  const n = c.hand.length, cw = 158, ch = 222;
  const spread = Math.min(134, n > 1 ? 790 / (n - 1) : 134);
  const startX = 640 - ((n - 1) * spread) / 2 - cw / 2;
  c.hand.forEach((card, i) => {
    const d = cardDef(card);
    const x = startX + i * spread;
    const angle = (i - (n - 1) / 2) * 0.035;
    const hovered = G.mouse.x >= x && G.mouse.x <= x + cw && G.mouse.y >= 500 && G.mouse.y <= 716 &&
      (i === n - 1 || G.mouse.x < startX + (i + 1) * spread + 40);
    const lift = hovered || G.selectedCard === i ? -34 : Math.abs(i - (n - 1) / 2) * 7;
    drawCard(card, x, 502 + lift, cw, ch, {
      angle, hover: hovered, selected: G.selectedCard === i,
      dim: d.curse || d.cost > c.energy,
    });
    text(String(i + 1), x + cw - 16, 502 + lift + 18, 13, 'rgba(255,255,255,0.75)', 'center', 800, 'Verdana, sans-serif');
    btn(x, 486 + lift, Math.min(cw, spread + 40), 230, () => clickCard(i),
      { cardIndex: i, tip: `${d.name} — ${cardText(d)}` });
  });
}

function drawReward() {
  background(G.run.floor >= 8 ? 2 : 1); hud();
  const r = G.reward;
  text('VICTORY — CHOOSE A CARD', 640, 104, 36, '#fff3d6', 'center', 900);
  text(`+${r.gold} gold looted${r.potion ? ` · found ${POTIONS[r.potion].name}` : ''}${r.relic ? ` · relic: ${RELICS[r.relic].name}` : ''} · HP ${G.run.hp}/${G.run.maxHp}`,
    640, 142, 18, '#ffd76a', 'center', 700);
  const n = r.cards.length, cw = 196, ch = 276, gap = 34;
  const startX = 640 - (n * cw + (n - 1) * gap) / 2;
  r.cards.forEach((id, i) => {
    const x = startX + i * (cw + gap), y = 186;
    const hov = G.mouse.x >= x && G.mouse.x <= x + cw && G.mouse.y >= y && G.mouse.y <= y + ch;
    drawCard(mkCard(id), x, y + (hov ? -14 : 0), cw, ch, { hover: hov });
    btn(x, y - 14, cw, ch + 14, () => {
      G.run.deck.push(mkCard(id)); sfx.gold();
      say(`${CARDS[id].name} added to your deck (${G.run.deck.length} cards).`);
      finishReward();
    }, { tip: `Draft ${CARDS[id].name}` });
  });
  if (r.relic) {
    panel(340, 492, 600, 64, 'rgba(42,32,10,0.92)', 'rgba(255,201,77,0.8)');
    text(`${RELICS[r.relic].glyph}  ${RELICS[r.relic].name} — ${RELICS[r.relic].text}`, 640, 524, 19, '#ffd76a', 'center', 800);
  }
  const skip = { x: 540, y: r.relic ? 584 : 512, w: 200, h: 54 };
  drawButton(skip, 'Skip card', 'a leaner deck draws better');
  btn(skip.x, skip.y, skip.w, skip.h, () => finishReward());
}
function finishReward() {
  const r = G.reward;
  if (r.relic) gainRelic(G.run, r.relic);
  if (r.potion) {
    const slot = G.run.potions.indexOf(null);
    if (slot >= 0) G.run.potions[slot] = r.potion;
  }
  G.reward = null; G.combat = null;
  if (G.run.floor >= 14) return endRun(true);
  G.screen = 'map'; saveRun();
}

function drawShop() {
  background(1); hud();
  const run = G.run, s = G.shop;
  text('⚖  THE MOTH MERCHANT', 640, 96, 34, '#fff3d6', 'center', 900);
  text(`"Fine cards, keeper. No refunds."   ·   You have ◆ ${run.gold}`, 640, 132, 17, '#aeb9cf', 'center', 600);
  const cw = 168, ch = 236, gap = 22;
  const startX = 640 - (5 * cw + 4 * gap) / 2;
  s.cards.forEach((item, i) => {
    const x = startX + i * (cw + gap), y = 168;
    if (item.sold) {
      panel(x, y, cw, ch, 'rgba(10,13,28,0.7)');
      text('SOLD', x + cw / 2, y + ch / 2, 24, '#66738f', 'center', 900);
      return;
    }
    const hov = G.mouse.x >= x && G.mouse.x <= x + cw && G.mouse.y >= y && G.mouse.y <= y + ch;
    drawCard(mkCard(item.id), x, y + (hov ? -10 : 0), cw, ch, { hover: hov, price: item.price, afford: run.gold >= item.price });
    btn(x, y - 10, cw, ch + 44, () => {
      if (run.gold < item.price) return say('Not enough gold.');
      run.gold -= item.price; item.sold = true;
      run.deck.push(mkCard(item.id)); sfx.gold();
      say(`Bought ${CARDS[item.id].name}.`);
    }, { tip: `Buy ${CARDS[item.id].name} for ${item.price}` });
  });
  // relic / potion / remove row
  const rowY = 462;
  const offers = [];
  if (s.relic && !s.relicSold) offers.push({ label: `${RELICS[s.relic].glyph} ${RELICS[s.relic].name}`, sub: `${RELICS[s.relic].text} · ◆ ${s.relicPrice}`, act: () => {
    if (run.gold < s.relicPrice) return say('Not enough gold.');
    run.gold -= s.relicPrice; s.relicSold = true; gainRelic(run, s.relic); sfx.gold(); say(`Relic gained: ${RELICS[s.relic].name}.`);
  }});
  if (!s.potionSold) offers.push({ label: `${POTIONS[s.potion].glyph} ${POTIONS[s.potion].name}`, sub: `${POTIONS[s.potion].text} · ◆ ${s.potionPrice}`, act: () => {
    if (run.gold < s.potionPrice) return say('Not enough gold.');
    const slot = run.potions.indexOf(null);
    if (slot < 0) return say('Potion belt is full.');
    run.gold -= s.potionPrice; s.potionSold = true; run.potions[slot] = s.potion; sfx.gold();
  }});
  offers.push({ label: '✕ Card Removal', sub: `Remove a card from your deck · ◆ ${s.removePrice}`, act: () => {
    if (run.gold < s.removePrice) return say('Not enough gold.');
    G.removeMode = true; G.showDeck = true;
  }});
  offers.forEach((o, i) => {
    const b = { x: 190 + i * 310, y: rowY, w: 290, h: 72 };
    drawButton(b, o.label, o.sub);
    btn(b.x, b.y, b.w, b.h, o.act);
  });
  const leave = { x: 540, y: 586, w: 200, h: 56 };
  drawButton(leave, 'Leave shop', 'back to the map');
  btn(leave.x, leave.y, leave.w, leave.h, () => { G.shop = null; G.screen = 'map'; saveRun(); sfx.click(); });
}

function drawRest() {
  background(1); hud();
  const run = G.run;
  text('♨  A QUIET LANDING', 640, 110, 36, '#fff3d6', 'center', 900);
  // campfire
  const fx0 = 640, fy0 = 330;
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(fx0, fy0 + 66, 130, 24, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(fx0 - 66, fy0 + 58); ctx.lineTo(fx0 + 58, fy0 + 34); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx0 + 66, fy0 + 58); ctx.lineTo(fx0 - 58, fy0 + 34); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const fh = 84 - i * 22 + Math.sin(G.time * 8 + i * 2) * 9;
    ctx.fillStyle = ['rgba(255,110,40,0.85)', 'rgba(255,170,50,0.9)', 'rgba(255,225,140,0.95)'][i];
    ctx.beginPath();
    ctx.moveTo(fx0 - 40 + i * 13, fy0 + 44);
    ctx.quadraticCurveTo(fx0, fy0 + 44 - fh, fx0 + 40 - i * 13, fy0 + 44);
    ctx.closePath(); ctx.fill();
  }
  drawPlayer(400, 330, 0.95);
  if (!G.restMode) {
    const healAmt = Math.round(run.maxHp * 0.3);
    const b1 = { x: 330, y: 478, w: 290, h: 78 }, b2 = { x: 660, y: 478, w: 290, h: 78 };
    drawButton(b1, '♥ Rest', `heal ${healAmt} HP (30%)`);
    drawButton(b2, '⚒ Smith', 'upgrade a card');
    btn(b1.x, b1.y, b1.w, b1.h, () => {
      const got = heal(run, healAmt, null); sfx.heal();
      say(`Rested. +${got} HP.`);
      if (run.relics.includes('anvil')) { G.restMode = 'upgrade'; say('Pocket Anvil: also upgrade a card!'); }
      else { G.screen = 'map'; saveRun(); }
    });
    btn(b2.x, b2.y, b2.w, b2.h, () => { G.restMode = 'upgrade'; sfx.click(); });
    text(`HP ${run.hp}/${run.maxHp} · deck ${run.deck.length} cards`, 640, 600, 17, '#aeb9cf', 'center', 600);
  } else {
    text('Choose a card to upgrade ★', 640, 452, 22, '#ffd76a', 'center', 800);
    drawDeckGrid((card) => {
      if (card.upgraded || !CARDS[card.id].up) return say('That card cannot be upgraded.');
      card.upgraded = true; sfx.gold();
      say(`${CARDS[card.id].name} upgraded to ${CARDS[card.id].name}+!`);
      G.restMode = null; G.screen = 'map'; saveRun();
    }, 478);
  }
}

function drawEvent() {
  background(2); hud();
  const ev = G.event;
  panel(290, 130, 700, 420);
  text('?', 640, 196, 54, '#c9a8ff', 'center', 900);
  text(ev.title, 640, 252, 34, '#fff3d6', 'center', 900);
  wrap(ev.body, 640, 300, 600, 18, '#c8d2e0', 25);
  if (G.eventMsg.length) {
    G.eventMsg.forEach((m, i) => text(m, 640, 372 + i * 26, 18, '#8fe388', 'center', 700));
    const b = { x: 540, y: 462, w: 200, h: 54 };
    drawButton(b, 'Continue', 'back to the map');
    btn(b.x, b.y, b.w, b.h, () => { G.event = null; G.eventMsg = []; G.screen = 'map'; saveRun(); });
  } else {
    ev.choices.forEach((ch, i) => {
      const b = { x: 420, y: 356 + i * 66, w: 440, h: 54 };
      drawButton(b, ch.label);
      btn(b.x, b.y, b.w, b.h, () => chooseEvent(ch));
    });
  }
}
function chooseEvent(ch) {
  const run = G.run;
  if (ch.fx.elite) {
    say('The duelist bows. En garde!');
    return beginCombat('elite', true);
  }
  if (ch.fx.remove) { G.removeMode = true; G.showDeck = true; G.eventMsg = ['Choose a card to remove.']; return; }
  G.eventMsg = applyEventFx(run, ch.fx);
  if (!G.eventMsg.length) G.eventMsg = ['You walk on.'];
  sfx.gold();
}

function drawDeckGrid(onPick, topY = 120) {
  const run = G.run;
  const cols = 8, cw = 138, chh = 150, gap = 12;
  const startX = 640 - (cols * cw + (cols - 1) * gap) / 2;
  run.deck.forEach((card, i) => {
    const x = startX + (i % cols) * (cw + gap), y = topY + Math.floor(i / cols) * (chh + gap);
    if (y + chh > 712) return;
    const hov = G.mouse.x >= x && G.mouse.x <= x + cw && G.mouse.y >= y && G.mouse.y <= y + chh;
    drawCard(card, x, y, cw, chh + 44, { hover: hov });
    if (onPick) btn(x, y, cw, chh + 44, () => onPick(card), { tip: CARDS[card.id].name });
  });
}
function drawDeckOverlay() {
  ctx.fillStyle = 'rgba(5,7,16,0.92)'; ctx.fillRect(0, 0, W, H);
  text(G.removeMode ? '✕ CHOOSE A CARD TO REMOVE' : `YOUR DECK — ${G.run.deck.length} cards`, 640, 52, 30, '#fff3d6', 'center', 900);
  text(G.removeMode ? 'Removal is permanent. Click a card.' : 'Click outside or press D / Esc to close.', 640, 84, 15, '#aeb9cf', 'center', 500);
  drawDeckGrid(G.removeMode ? (card) => {
    const run = G.run;
    if (G.screen === 'shop') run.gold -= G.shop.removePrice;
    run.deck = run.deck.filter((c) => c !== card);
    G.removeMode = false; G.showDeck = false; sfx.kill();
    say(`${CARDS[card.id].name} removed from your deck.`);
    if (G.screen === 'event') { /* stay, Continue button waits */ }
  } : null, 108);
  const close = { x: 1150, y: 24, w: 96, h: 44 };
  drawButton(close, '✕ Close');
  btn(close.x, close.y, close.w, close.h, () => { G.showDeck = false; G.removeMode = false; });
}

function drawEnd(won) {
  background(won ? 1 : 2);
  const run = G.run;
  if (won) { drawPlayer(640, 300, 1.3); sfx; }
  else drawEnemy({ shape: 'bell', hue: 260, uid: 5, flash: 0, shake: 0 }, 640, 290, 1.05);
  text(won ? '🔔 THE BELL RINGS TRUE' : 'THE LANTERN GOES DARK', 640, 108, 44, won ? '#ffd76a' : '#ff8fa8', 'center', 900);
  text(won ? 'Dawn pours down the spire. The drowned streets breathe again.' :
    `You fell on floor ${run.floor + 1}. The spire keeps your light… this time.`,
    640, 150, 18, '#c8d2e0', 'center', 600);
  panel(390, 452, 500, 150);
  const rows = [
    ['Score', scoreRun(run)], ['Floors climbed', `${Math.min(15, run.floor + (won ? 1 : 0))} / 15`],
    ['Enemies extinguished', run.kills], ['Cards played', run.cardsPlayed],
    ['Deck size / relics', `${run.deck.length} / ${run.relics.length}`],
    ['Ascension', run.ascension],
  ];
  rows.forEach(([k, v], i) => {
    const x = 440 + (i % 2) * 260, y = 488 + Math.floor(i / 2) * 38;
    text(k, x, y, 14, '#93a0ba', 'left', 600, 'Verdana, sans-serif');
    text(String(v), x + 168, y, 19, '#fff', 'right', 800);
  });
  const again = { x: 430, y: 626, w: 200, h: 54 }, title = { x: 660, y: 626, w: 200, h: 54 };
  drawButton(again, '↻ New run', 'fresh seed');
  drawButton(title, 'Title', 'change Ascension');
  btn(again.x, again.y, again.w, again.h, () => { G.seed = (Date.now() % 900000) + 1000; startRun(); });
  btn(title.x, title.y, title.w, title.h, () => { G.screen = 'title'; G.run = null; G.combat = null; });
}

// ---------- flow ----------
const SAVE_KEY = 'emberfall-save';
function saveRun() {
  const r = G.run; if (!r || r.over) return;
  const { rng, ...rest } = r;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(rest)); } catch { /* private mode */ }
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw);
    r.rng = makeRng(r.seed + r.floor * 7919 + r.deck.length * 131);
    return r;
  } catch { return null; }
}
function continueRun() {
  const r = loadSave(); if (!r) return;
  G.run = r; G.combat = null; G.reward = null; G.shop = null; G.event = null;
  G.ascension = r.ascension; G.seed = r.seed;
  G.screen = 'map';
  say(`Continued on floor ${r.floor + 1}. The lantern still burns.`);
  sfx.bell();
}
function startRun() {
  G.run = newRun(G.seed, G.ascension);
  G.combat = null; G.reward = null; G.shop = null; G.event = null;
  G.selectedCard = -1; G.selectedPotion = -1; G.showDeck = false;
  meta.runs++; saveMeta();
  G.screen = 'map'; saveRun();
  say('Choose a glowing node to begin floor 1.');
  sfx.bell();
}
function enterNode(node) {
  const run = G.run;
  run.node = node.id; run.floor = node.floor;
  node.done = true; run.visited.push(node.id);
  sfx.click();
  if (node.kind === 'battle' || node.kind === 'elite' || node.kind === 'boss') beginCombat(node.kind);
  else if (node.kind === 'shop') { G.shop = shopStock(run); G.screen = 'shop'; }
  else if (node.kind === 'rest') { G.restMode = null; G.screen = 'rest'; }
  else if (node.kind === 'event') { G.event = pickEvent(run); G.eventMsg = []; G.screen = 'event'; }
}
function beginCombat(kind, fromEvent = false) {
  const run = G.run;
  G.combat = startCombat(run, kind);
  G.combat.fromEvent = fromEvent;
  G.selectedCard = -1; G.selectedPotion = -1;
  const fx = [];
  startTurn(run, G.combat, fx);
  G.screen = 'combat';
  if (kind === 'boss') { sfx.bell(); say('THE DROWNED BELL tolls. Read its intent — survive the charge!'); }
  else if (kind === 'elite') say('An elite! Win a relic.');
}
function applyFx(fx) {
  const c = G.combat;
  enemyPositions(c);
  for (const f of fx) {
    const e = c.enemies.find((en) => en.uid === f.target);
    const x = f.target === 'player' ? 300 : e ? e.x : 640;
    const y = f.target === 'player' ? 250 : e ? e.y - 60 : 300;
    if (f.kind === 'hit' || f.kind === 'poison' || f.kind === 'reflect') {
      G.floaters.push({ x: x + (Math.random() - 0.5) * 50, y, text: `-${f.amount}`, color: f.kind === 'poison' ? '#8fe388' : '#ffd76a', t: 0, size: 30 });
      burst(x, y + 30, '#ffb13c', 14);
      sfx.hit();
    } else if (f.kind === 'playerHit') {
      G.floaters.push({ x, y, text: f.amount ? `-${f.amount}` : 'BLOCKED', color: f.amount ? '#ff5c7a' : '#7ad0ff', t: 0, size: 30 });
      if (f.amount) { G.shake = 0.45; sfx.hurt(); }
      burst(x, y + 40, '#ff5c7a', 10);
    } else if (f.kind === 'block' || f.kind === 'eblock') {
      G.floaters.push({ x, y, text: `⛨ +${f.amount}`, color: '#7ad0ff', t: 0, size: 24 });
      sfx.block();
    } else if (f.kind === 'heal') {
      G.floaters.push({ x, y, text: `♥ +${f.amount}`, color: '#8fe388', t: 0, size: 26 });
      sfx.heal();
    } else if (f.kind === 'status') {
      G.floaters.push({ x, y: y - 26, text: f.text, color: '#c9a8ff', t: 0, size: 21 });
    } else if (f.kind === 'kill') {
      burst(x, y + 40, '#ffc94d', 42);
      sfx.kill();
    }
  }
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 190;
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: 0.55 + Math.random() * 0.5, color, r: 2 + Math.random() * 3.4 });
  }
}
function afterCombatCheck() {
  const c = G.combat;
  if (!c || !c.over) return false;
  if (c.over === 'lose') { endRun(false); return true; }
  const kind = c.kind;
  G.reward = combatReward(G.run, kind);
  if (c.fromEvent) G.reward.gold += 40, G.run.gold += 40;
  G.screen = 'reward';
  sfx.win();
  return true;
}
function clickCard(i) {
  const c = G.combat; if (!c || c.over) return;
  const card = c.hand[i]; if (!card) return;
  const d = cardDef(card);
  if (d.curse) return say('Waterlogged is unplayable — it just drips.');
  if (d.cost > c.energy) return say(`Not enough Ember (need ${d.cost}, have ${c.energy}).`);
  const alive = c.enemies.filter((e) => e.hp > 0);
  if (d.target === 'enemy' && alive.length > 1 && G.selectedCard !== i) {
    G.selectedCard = i; G.selectedPotion = -1; sfx.card();
    say(`Target for ${d.name}: click an enemy.`);
    return;
  }
  G.selectedCard = -1;
  sfx.card();
  applyFx(playCard(G.run, c, i, alive[0]));
  afterCombatCheck();
}
function clickEnemy(e) {
  const c = G.combat; if (!c) return;
  if (G.selectedPotion >= 0) {
    const slot = G.selectedPotion; G.selectedPotion = -1;
    applyFx(usePotion(G.run, c, slot, e));
    afterCombatCheck();
    return;
  }
  if (G.selectedCard >= 0) {
    const i = G.selectedCard; G.selectedCard = -1;
    sfx.card();
    applyFx(playCard(G.run, c, i, e));
    afterCombatCheck();
    return;
  }
  const [il] = intentLabel(e, c);
  say(`${e.name}: ${e.hp}/${e.maxHp} HP · intent ${il}${e.poison ? ` · Burn ${e.poison}` : ''}${e.vuln ? ` · Vulnerable ${e.vuln}` : ''}`);
}
function clickPotion(i) {
  const run = G.run;
  const id = run.potions[i]; if (!id) return;
  if (G.screen !== 'combat' || !G.combat) return say(`${POTIONS[id].name}: ${POTIONS[id].text} (use in combat)`);
  if (id === 'fire' && G.combat.enemies.filter((e) => e.hp > 0).length > 1) {
    G.selectedPotion = i; G.selectedCard = -1;
    say('Fire Potion: click a target enemy.');
    return;
  }
  applyFx(usePotion(run, G.combat, i, G.combat.enemies.find((e) => e.hp > 0)));
  afterCombatCheck();
}
function doEndTurn() {
  const c = G.combat; if (!c || c.over) return;
  G.selectedCard = -1; G.selectedPotion = -1;
  sfx.turn();
  applyFx(endTurn(G.run, c));
  afterCombatCheck();
}
function endRun(won) {
  const run = G.run;
  run.over = won ? 'win' : 'lose';
  const shards = Math.floor(scoreRun(run) / 40);
  meta.shards += shards;
  if (won) { meta.wins++; meta.bestAsc = Math.max(meta.bestAsc, run.ascension); sfx.win(); }
  else sfx.lose();
  saveMeta();
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  say(`+${shards} meta-shards banked.`);
  G.screen = won ? 'victory' : 'gameover';
  G.combat = null;
}

// ---------- input ----------
function toGame(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left - ox) / scale, y: (ev.clientY - r.top - oy) / scale };
}
canvas.addEventListener('pointermove', (ev) => { G.mouse = toGame(ev); });
canvas.addEventListener('pointerdown', (ev) => {
  const p = toGame(ev); G.mouse = p;
  // topmost button = last registered that contains the point
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    if (inRect(p.x, p.y, G.buttons[i])) { G.buttons[i].action(); return; }
  }
  if (G.showDeck) { G.showDeck = false; G.removeMode = false; }
});
addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'm') { setMuted(!isMuted()); localStorage.setItem('emberfall-muted', isMuted() ? '1' : '0'); say(isMuted() ? 'Sound off.' : 'Sound on.'); }
  if (k === 'd' && G.run) G.showDeck = !G.showDeck;
  if (k === 'escape') { G.selectedCard = -1; G.selectedPotion = -1; G.showDeck = false; G.removeMode = false; }
  if (G.screen === 'title' && (k === 'enter' || k === ' ')) startRun();
  if (G.screen === 'combat') {
    if (k === 'e' || k === ' ' || k === 'enter') { ev.preventDefault(); doEndTurn(); }
    const n = parseInt(k, 10);
    if (n >= 1 && n <= 9 && G.combat && G.combat.hand[n - 1]) clickCard(n - 1);
  }
});

// ---------- screenshot scenes (?shot=...) ----------
function shotScene(name, seed) {
  G.seed = seed; G.ascension = 2;
  if (name === 'title') { G.screen = 'title'; return; }
  G.run = newRun(seed, 2);
  const run = G.run;
  run.hp = 54; run.maxHp = 84; run.gold = 187;
  run.deck.push(mkCard('immolate'), mkCard('barrage', true), mkCard('fortify'), mkCard('focus', true), mkCard('venom'), mkCard('aegis'));
  run.relics = ['emberheart', 'brasskey', 'whetstone', 'goldtooth', 'mothwing'];
  run.potions = ['fire', 'energy', 'heal'];
  // mark a plausible path
  layoutMap(run);
  let node = run.map[0][1] || run.map[0][0];
  for (let f = 0; f <= 6; f++) {
    node.done = true; run.visited.push(node.id);
    if (f < 6) node = nodeById(run, node.next[0]);
  }
  run.node = node.id; run.floor = 6;
  if (name === 'map') { G.screen = 'map'; return; }
  if (name === 'reward') {
    G.reward = { gold: 38, cards: ['nova', 'execution', 'frenzy'], relic: 'lantern', potion: 'strength' };
    G.screen = 'reward'; return;
  }
  // combat: elite-ish two-enemy mid-fight
  G.combat = startCombat(run, 'elite');
  const c = G.combat;
  c.kind = 'elite';
  c.enemies = c.enemies.slice(0, 1);
  startTurn(run, c, []);
  c.turn = 3; c.energy = 2; c.block = 11; c.strength = 2; c.thorns = 2; c.plated = 3;
  c.hand = [mkCard('immolate'), mkCard('barrage', true), mkCard('fortify'), mkCard('venom'), mkCard('expose'), mkCard('surge')];
  c.drawPile = run.deck.slice(0, 9); c.discard = run.deck.slice(9, 14);
  c.log = ['— Turn 3: drew 6, 3 Ember —', 'You play Kindle+. Gained 3 Strength.', 'Brass Golem gains 14 Block.', 'You play Arc Sweep.', 'Drowned Wraith takes 9 (Vulnerable).', 'Wraith dims your lantern (Weak).'];
  const e = c.enemies[0];
  e.hp = Math.round(e.maxHp * 0.62); e.vuln = 2; e.poison = 4; e.block = 6;
  e.intent = { kind: 'attack', amount: 13, hits: 1 };
  // add a second enemy by hand for a richer frame
  const wraith = { uid: 777001, id: 'wraith', name: 'Drowned Wraith', shape: 'wraith', hue: 230,
    hp: 21, maxHp: 36, block: 0, strength: 0, weak: 1, vuln: 2, poison: 3,
    intent: { kind: 'attack', amount: 7, hits: 2 }, moveIdx: 2, x: 0, y: 0, flash: 0, shake: 0 };
  c.enemies = [wraith, e];
  G.floaters = [
    { x: 812, y: 210, text: '-14', color: '#ffd76a', t: -0.55, size: 34 },
    { x: 478, y: 306, text: 'Block +11', color: '#7ad0ff', t: -0.4, size: 25 },
  ];
  G.screen = 'combat';
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  G.time += dt;
  G.buttons = [];
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.fillStyle = '#070912'; ctx.fillRect(0, 0, innerWidth, innerHeight);
  ctx.translate(ox, oy); ctx.scale(scale, scale);
  if (G.shake > 0) { ctx.translate((Math.random() - 0.5) * 14 * G.shake, (Math.random() - 0.5) * 10 * G.shake); G.shake -= dt * 1.6; }
  rr(0, 0, W, H, 0); ctx.save(); ctx.clip();
  if (G.screen === 'title') drawTitle();
  else if (G.screen === 'map') drawMap();
  else if (G.screen === 'combat') drawCombat();
  else if (G.screen === 'reward') drawReward();
  else if (G.screen === 'shop') drawShop();
  else if (G.screen === 'rest') drawRest();
  else if (G.screen === 'event') drawEvent();
  else if (G.screen === 'victory') drawEnd(true);
  else if (G.screen === 'gameover') drawEnd(false);
  if (G.showDeck && G.run) { G.buttons = G.buttons.filter((b) => b.y < 54); drawDeckOverlay(); }
  // particles + floaters
  for (const p of G.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  G.particles = G.particles.filter((p) => p.t < p.life);
  for (const f of G.floaters) {
    f.t += dt;
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.15);
    text(f.text, f.x, f.y - f.t * 56, f.size, f.color, 'center', 900);
  }
  ctx.globalAlpha = 1;
  G.floaters = G.floaters.filter((f) => f.t < 1.15);
  if (G.combat) for (const e of G.combat.enemies) { e.flash = Math.max(0, e.flash - dt * 3.2); e.shake = Math.max(0, e.shake - dt * 3); }
  // tooltip + message
  const hovBtn = [...G.buttons].reverse().find((b) => b.tip && inRect(G.mouse.x, G.mouse.y, b));
  if (hovBtn && !G.showDeck) {
    ctx.font = '600 14px Verdana, sans-serif';
    const w = Math.min(460, ctx.measureText(hovBtn.tip).width + 28);
    const x = Math.max(8, Math.min(W - w - 8, G.mouse.x - w / 2));
    const y = Math.max(62, G.mouse.y - 52);
    panel(x, y, w, 36, 'rgba(8,10,22,0.95)', 'rgba(255,201,77,0.7)');
    text(hovBtn.tip, x + w / 2, y + 19, 14, '#fff', 'center', 600, 'Verdana, sans-serif');
  }
  if (G.message && G.time - G.messageAt < 4.5) {
    ctx.font = '700 16px Georgia, serif';
    const w = ctx.measureText(G.message).width + 40;
    panel(640 - w / 2, 664, w, 40, 'rgba(8,10,22,0.92)', 'rgba(255,201,77,0.65)');
    text(G.message, 640, 685, 16, '#ffe9a8', 'center', 700);
  }
  ctx.restore();
  requestAnimationFrame(frame);
}

const params = new URLSearchParams(location.search);
if (params.has('shot')) shotScene(params.get('shot'), parseInt(params.get('seed') || '7', 10));
document.getElementById('status').textContent =
  'Emberfall Spire: a roguelike deckbuilder. Begin the climb, choose map nodes, play cards, end turn with E.';
window.EMBERFALL = {
  get state() {
    return {
      screen: G.screen,
      hp: G.run?.hp, maxHp: G.run?.maxHp, gold: G.run?.gold, floor: G.run?.floor,
      deck: G.run?.deck.length, relics: G.run?.relics.length,
      hand: G.combat?.hand.map((c) => c.id), energy: G.combat?.energy,
      enemies: G.combat?.enemies.map((e) => ({ name: e.name, hp: e.hp, intent: e.intent })),
      buttons: G.buttons.length,
    };
  },
  buttons: () => G.buttons.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h, tip: b.tip || null, cardIndex: b.cardIndex ?? null })),
  startRun, enterNode, clickCard, doEndTurn,
  available: () => (G.run ? availableNodes(G.run).map((n) => ({ id: n.id, kind: n.kind, x: n.x, y: n.y })) : []),
};
requestAnimationFrame(frame);
