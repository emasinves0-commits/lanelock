// main.ts — the program LANELOCK hands in.
//
// One job, done carefully: stage the playable game and its four
// screenshots into the output directory, then ask the make.fun game
// library to describe exactly those staged bytes as dossier.json.
// Everything the dossier claims — the cover image, the source text,
// the file inventory — is read back from the staged copy, never from
// the repository layout, so the hand-in can never describe files the
// grader will not see.
//
// Before anything is staged, this program audits the repository it
// was handed: the entry page must exist, the screenshot set must be
// a legal cover-plus-shots hand-in, every screenshot must fit the
// byte cap, and the game's signature mechanic — THE CALL, the lane
// declaration that pays double and teaches the opponent three times
// as fast — must still be wired through the code the dossier will
// print. An audit failure stops the build with a named reason
// instead of shipping a dossier that contradicts the game.
//
// Runtime contract: Node.js and Bun run this file identically. Only
// node:fs, node:path and node:url are imported; there is no build
// step, no network access and no Bun-specific API. Paths resolve
// from this file's own directory, and MAKEFUN_OUTPUT_DIR stands in
// for /output when the grader's directory is not present.

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// ---------------------------------------------------------------------
// Locations and limits
// ---------------------------------------------------------------------

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputRoot = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const GAME_DIR = join(repoRoot, 'game');
const SHOTS_DIR = join(repoRoot, 'screenshots');
const ENTRY_PAGE = join(GAME_DIR, 'index.html');
const STAGED_GAME = join(outputRoot, 'game');
const STAGED_SHOTS = join(outputRoot, 'screenshots');
const DOSSIER_PATH = join(outputRoot, 'dossier.json');

// The caps handed to the dossier builder. The screenshot numbers are
// also enforced by the audit below, before staging, so an oversized
// render is refused here with its filename attached rather than
// surfacing later as an anonymous dossier limit.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
} as const;

const IMAGE_NAME = /\.(jpe?g|png)$/i;
const MIN_SHOTS = 3;

// ---------------------------------------------------------------------
// Small reporting helpers
// ---------------------------------------------------------------------

// Every audit refusal funnels through here: one prefix, one reason,
// exit code 1. The grader and a human reader see the same sentence.
function refuse(reason: string): never {
  console.error(`LANELOCK hand-in refused: ${reason}`);
  process.exit(1);
}

function readTextOrRefuse(path: string, what: string): string {
  if (!existsSync(path)) refuse(`${what} is missing at ${path}`);
  return readFileSync(path, 'utf8');
}

// ---------------------------------------------------------------------
// Audit 1 — the game itself is present and enterable
// ---------------------------------------------------------------------

function auditEntryPage(): void {
  if (!existsSync(ENTRY_PAGE)) {
    refuse(
      `game/index.html not found beside main.ts (looked in ${GAME_DIR}); ` +
        'the hand-in expects the repository layout game/ + screenshots/ + main.ts',
    );
  }
  const html = readTextOrRefuse(ENTRY_PAGE, 'game/index.html');
  if (!/<canvas/i.test(html)) {
    refuse('game/index.html declares no <canvas>; LANELOCK is a canvas game and the dossier cover must show it');
  }
  if (!/src=/.test(html)) {
    refuse('game/index.html loads no script; the staged game would open on a blank pitch');
  }
}

// ---------------------------------------------------------------------
// Audit 2 — the screenshot set is a legal cover plus shots
// ---------------------------------------------------------------------

interface ShotFact {
  name: string;
  bytes: number;
  isCover: boolean;
}

// Screenshots are ordered by filename and the first one is the cover
// the judge sees fitted inside 768×480, so the audit reports the
// cover by name and checks every render against the byte cap the
// dossier will enforce anyway.
function auditScreenshots(): ShotFact[] {
  if (!existsSync(SHOTS_DIR)) {
    refuse('screenshots/ is missing; the hand-in needs 3 or 4 real renders of the game');
  }
  const names = readdirSync(SHOTS_DIR)
    .filter((name) => IMAGE_NAME.test(name))
    .sort();
  if (names.length < MIN_SHOTS) {
    refuse(
      `screenshots/ holds ${names.length} image(s); the hand-in needs at least ${MIN_SHOTS} real renders`,
    );
  }
  if (names.length > CAPS.screenshots.max) {
    refuse(
      `screenshots/ holds ${names.length} images, over the ${CAPS.screenshots.max} the dossier accepts`,
    );
  }
  return names.map((name, index) => {
    const bytes = statSync(join(SHOTS_DIR, name)).size;
    if (bytes > CAPS.screenshots.max_bytes) {
      refuse(
        `screenshots/${name} is ${bytes} bytes, over the ${CAPS.screenshots.max_bytes}-byte cap; re-render it smaller`,
      );
    }
    return { name, bytes, isCover: index === 0 };
  });
}

// ---------------------------------------------------------------------
// Audit 3 — THE CALL is still the game the title promises
// ---------------------------------------------------------------------

// The title sells one mechanic: call a lane out loud, honoured calls
// pay double momentum plus a $700 gate, and a standing call makes
// that lane's read climb 3× faster because the opponent heard it.
// The audit reads the three files that carry that promise — the
// call engine, the HUD rail and the pitch painter — and refuses to
// stage a game whose code no longer says what its title says.
const CALL_PROMISES: ReadonlyArray<{ file: string; needle: string; meaning: string }> = [
  { file: 'game/src/lane-call.js', needle: '700', meaning: 'the $700 gate an honoured call pays' },
  { file: 'game/src/hud-panels.js', needle: 'THE CALL', meaning: 'the scoreboard row that tracks honoured calls' },
  { file: 'game/src/hud-panels.js', needle: 'HEARD IT', meaning: 'the warning that the opponent heard the call' },
  { file: 'game/src/pitch-renderer.js', needle: 'CALLED', meaning: 'the called-lane pill painted on the pitch' },
  { file: 'game/src/pitch-renderer.js', needle: 'CALL HONOURED', meaning: 'the settlement banner when the strike lands' },
];

function auditCallMechanic(): void {
  const cache = new Map<string, string>();
  for (const promise of CALL_PROMISES) {
    let source = cache.get(promise.file);
    if (source === undefined) {
      source = readTextOrRefuse(join(repoRoot, promise.file), promise.file);
      cache.set(promise.file, source);
    }
    if (!source.includes(promise.needle)) {
      refuse(
        `${promise.file} no longer mentions "${promise.needle}" (${promise.meaning}); ` +
          'the title promises THE CALL, so the staged code must still implement it',
      );
    }
  }
}

// ---------------------------------------------------------------------
// Staging and dossier
// ---------------------------------------------------------------------

// Stage first, describe second: the dossier builder reads the staged
// tree, so what it prints is byte-for-byte what the grader receives.
function stageHandIn(): void {
  mkdirSync(outputRoot, { recursive: true });
  cpSync(GAME_DIR, STAGED_GAME, { recursive: true });
  cpSync(SHOTS_DIR, STAGED_SHOTS, { recursive: true });
}

function writeDossier(): void {
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outputRoot, CAPS);
  } catch (error) {
    if (error instanceof DossierError) {
      refuse(`dossier refused (${error.limit ?? 'input'}): ${error.message}`);
    }
    refuse(`dossier failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  writeFileSync(DOSSIER_PATH, dossier);
}

// ---------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------

function main(): void {
  auditEntryPage();
  const shots = auditScreenshots();
  auditCallMechanic();
  stageHandIn();
  writeDossier();
  const cover = shots.find((shot) => shot.isCover);
  console.log(
    `LANELOCK build complete: game, ${shots.length} screenshots (cover ${cover?.name ?? 'none'}) ` +
      `and dossier.json written to ${outputRoot}`,
  );
}

main();
