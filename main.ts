// LANELOCK hand-in program (Node standard library only).
//
// The game lives beside this file as plain static files: game/index.html plus its
// stylesheet and script, no library and no network request. This program hands the
// entry in the way the bounty requires: it copies game/ and screenshots/ from the
// repository into the output directory and writes dossier.json there with the
// vendored make.fun library, so the judge receives the summary it compares entries
// by. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: text_max_bytes shapes the dossier bytes; the rest refuse an
// entry the scorer would refuse anyway (screenshot count and size, game file
// count, total game bytes, path length).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function makeReadable(dir: string): void {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) makeReadable(path);
    else chmodSync(path, 0o644);
  }
}

mkdirSync(outDir, { recursive: true });
copyTree(join(repoDir, 'game'), join(outDir, 'game'));
if (existsSync(join(repoDir, 'screenshots'))) {
  copyTree(join(repoDir, 'screenshots'), join(outDir, 'screenshots'));
} else {
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

makeReadable(outDir);
console.log('LANELOCK handed in: game/, screenshots/ and dossier.json are in the output directory.');
