// Dawn Market Angler — deterministic dossier generator.
//
// Running `node main.ts` copies game/ and screenshots/ from this repository
// into the output directory (/output, or $MAKEFUN_OUTPUT_DIR when set) and
// writes dossier.json there through the vendored make.fun game library.
// The copy is sorted and byte-for-byte, and buildDossier is a pure function
// of the copied tree, so two runs over the same repository produce an
// identical dossier.json — no clocks, no randomness, no network.

import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here: string = dirname(fileURLToPath(import.meta.url));
const out: string = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Start from a clean output tree so stale files from an earlier run can
// never leak into the dossier.
for (const part of ['game', 'screenshots']) {
  rmSync(join(out, part), { recursive: true, force: true });
}
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const dossier: string = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(out, 'dossier.json'), dossier);

// Print the dossier digest so two runs can be compared at a glance:
// identical sha256 means the entry reproduced byte-for-byte.
const digest: string = createHash('sha256').update(dossier).digest('hex');
console.log(`dawn-market-angler: dossier.json written to ${out} (${dossier.length} bytes)`);
console.log(`dawn-market-angler: dossier sha256 ${digest}`);
