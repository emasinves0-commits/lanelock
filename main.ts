// main.ts — LANELOCK's hand-in program.
//
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json with the make.fun game library, so
// the dossier describes exactly the files that were copied. Paths
// resolve from this file's own location; MAKEFUN_OUTPUT_DIR stands in
// for /output outside the grader. Node.js and Bun both run this file:
// it uses node:fs, node:path and node:url only — no Bun.* APIs, no
// build step, no network.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function requireInputs(): void {
  const indexHtml = join(here, 'game', 'index.html');
  if (!existsSync(indexHtml)) {
    console.error(`build input missing: ${indexHtml} — run from the repository root layout (game/ beside main.ts)`);
    process.exit(1);
  }
  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => /\.(jpe?g|png)$/i.test(name))
    : [];
  if (shots.length < 3) {
    console.error('build input missing: screenshots/ needs 3 or 4 real renders of the game');
    process.exit(1);
  }
}

function main(): void {
  requireInputs();
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(here, 'game'), join(outputDir, 'game'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
  try {
    const dossier = buildDossier(outputDir, caps);
    writeFileSync(join(outputDir, 'dossier.json'), dossier);
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(`dossier refused (${error.limit ?? 'input'}): ${error.message}`);
    } else {
      console.error(`dossier failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    process.exit(1);
  }
  console.log(`LANELOCK build complete: game, screenshots and dossier.json written to ${outputDir}`);
}

main();
