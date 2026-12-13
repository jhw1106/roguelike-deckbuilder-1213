// Emberfall Spire — make.fun entry program (Node 22, standard library only).
// The game itself is the static site under game/ (canvas, no build step, no
// network). This program hands it in: it copies game/ and screenshots/ next
// to itself into the output directory and writes dossier.json there using
// the vendored make.fun game library, exactly as the scorer recomputes it.
//
// Play locally:  node serve.ts        then open http://localhost:8080
// Test locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Emberfall Spire: game/ + screenshots/ copied, dossier.json written (${dossier.length} bytes).`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Emberfall Spire: dossier refused — ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
