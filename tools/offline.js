// Writes the list of files the game needs with no network into sw.js.
//
//   node tools/offline.js
//
// Follows the pages' scripts and every import from there. tools/test.js fails
// when the list in sw.js is not this one.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function offlineFiles() {
  const files = new Set(['index.html', 'v4/index.html', 'styles.css', 'switch.js']);
  const follow = (file) => {
    if (files.has(file)) return;
    files.add(file);
    const src = readFileSync(path.join(ROOT, file), 'utf8');
    for (const m of src.matchAll(/(?:from\s*|import\s*\(?\s*)'(\.[^']+\.js)'/g)) {
      follow(path.posix.normalize(path.posix.join(path.posix.dirname(file), m[1])));
    }
  };
  follow('src/main.js');
  for (const f of readdirSync(path.join(ROOT, 'assets/looks'))) files.add(`assets/looks/${f}`);
  return [...files].sort();
}

export const listedIn = (sw) => JSON.parse(sw.match(/const FILES = (\[[^\]]*\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));

if (process.argv[1]?.endsWith('offline.js')) {
  const at = path.join(ROOT, 'sw.js');
  const list = `const FILES = [\n${offlineFiles().map((f) => `  '${f}',`).join('\n')}\n];`;
  writeFileSync(at, readFileSync(at, 'utf8').replace(/const FILES = \[[^\]]*\];/, () => list));
  console.log(`${offlineFiles().length} files`);
}
