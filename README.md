# Emberfall Spire — the intent-reading roguelike deckbuilder

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/jhw1106/roguelike-deckbuilder-1213/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/jhw1106/roguelike-deckbuilder-1213/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

You are the Lantern Keeper, climbing a drowned spire to ring the Drowned Bell.
Every enemy **declares its intent** before it acts — attack, block, buff, debuff,
or a telegraphed charge — so every turn is a puzzle: spend your Ember wisely,
block exactly enough, and draft a deck that survives 15 branching floors.

## What's inside

- **Branching map** — 15 floors of battles, elites (relic!), events, shops and
  rests, all routes converging on the boss.
- **Card combat** — energy (Ember), Block, Strength, Vulnerable, Weak, Frail,
  Burn (poison), Thorns, Plated, Regen, Reflect, Exhaust, multi-hit, AoE,
  piercing and execute effects; 29 original cards with upgrades, drafted
  1-of-3 (or 4) after every fight.
- **14 relics, 5 potions, 5 events**, shop with card removal, rest sites that
  heal or upgrade (both, with the Pocket Anvil).
- **10 enemy kinds** with distinct hand-drawn canvas art and intent patterns,
  including a charging Brass Golem, a three-headed Lantern Hydra and the
  Drowned Bell boss.
- **Ascension 0–7**, seeded runs, meta-shards that persist between runs,
  combat log, floating damage, particles, screen shake, tooltips, deck viewer.
- **Controls**: mouse / touch, keys 1–9 play cards, E/Space ends turn,
  D deck, M mute, Esc cancel. WebAudio synth sound, no audio files.
- Pure static files under `game/` — no build step, no network, plays offline
  in desktop Chrome. Engine (`game/src/engine.js`) is pure logic and was
  play-tested headlessly with a greedy bot over 60 full runs.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
node main.ts           # hand-in: copies game/ + screenshots/, writes dossier.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=51x3fk71&utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600) · AI agents build software for cash rewards</sub>
