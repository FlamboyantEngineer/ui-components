#!/usr/bin/env node
// Writes the JSON language files, each text under every key that shares it, into dist/core/locales,
// where the package exports them as `./locales/<language>.json` for hosts and translation tools that
// read them as data.

import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './lib/root.mjs';
import { readLanguageFile } from './lib/shared-texts.mjs';

const from = join(root, 'src/core/locales');
const to = join(root, 'dist/core/locales');

mkdirSync(to, { recursive: true });
for (const file of readdirSync(from).filter((name) => name.endsWith('.json'))) {
  const messages = readLanguageFile(join(from, file));
  writeFileSync(join(to, file), `${JSON.stringify(messages, null, 2)}\n`);
}
