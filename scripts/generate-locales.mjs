#!/usr/bin/env node
// Writes each language file src/core/locales/<language>.json as the module
// src/core/locales/<language>.ts: its messages with their language, named by the file, which the
// library imports, so the built package needs no JSON import attributes. It also splits the English
// file by text module (src/core/strings/<area>.ts) into src/core/locales/en/<area>.ts, the default
// text each module carries, so a component bundles only the English of the modules it reads.
// Texts several keys share stand once in the JSON files (scripts/lib/shared-texts.mjs).
// Edit the JSON files, then run:
//   node scripts/generate-locales.mjs
// src/core/locales/index.test.ts fails while a module and its JSON file disagree.

import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import ts from 'typescript';
import { root } from './lib/root.mjs';
import { readLanguageFile } from './lib/shared-texts.mjs';

const localesDir = join(root, 'src/core/locales');
const stringsDir = join(root, 'src/core/strings');
const englishDir = join(localesDir, 'en');
const names = new Intl.DisplayNames('en', { type: 'language' });
const header = (file) =>
  `// Generated from ${file} by scripts/generate-locales.mjs. Edit the JSON file, not this one.`;

for (const file of readdirSync(localesDir).filter((name) => name.endsWith('.json'))) {
  const language = basename(file, '.json');
  const messages = readLanguageFile(join(localesDir, file));
  const target = join(localesDir, `${language}.ts`);
  // One line, as the emoji data is: a generated file stays within the line limits, and the
  // annotation keeps every key type-checked against UiMessages.
  const source = [
    header(file),
    `import type { UiMessages, UiTranslation } from '../strings.js';`,
    '',
    `/** ${names.of(language)} messages and their language${language === 'en' ? ', the built-in one' : ''}, for \`UiProvider\`'s \`translation\`. */`,
    '// prettier-ignore',
    `export const ${language}: UiTranslation<UiMessages> = { language: ${JSON.stringify(language)}, messages: ${JSON.stringify(messages)} };`,
    '',
  ].join('\n');
  writeFileSync(target, source);
  console.log(`Wrote ${target}`);
}

/** Each text module's file name, the interface it declares its text with, and that text's keys. */
function readModules() {
  const files = readdirSync(stringsDir)
    .filter((name) => name.endsWith('.ts') && name !== 'index.ts' && !name.endsWith('.test.ts'))
    .map((name) => join(stringsDir, name));
  const program = ts.createProgram(files, {
    strict: true,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    target: ts.ScriptTarget.ES2022,
    noEmit: true,
  });
  const checker = program.getTypeChecker();
  return files.map((path) => {
    const source = program.getSourceFile(path);
    if (!source) throw new Error(`${path} could not be read`);
    const match = /defineStrings<(\w+)>/.exec(source.text);
    if (!match) throw new Error(`${path} declares no text module`);
    const name = match[1];
    const declaration = source.statements.find(
      (node) => ts.isInterfaceDeclaration(node) && node.name.text === name,
    );
    if (!declaration) throw new Error(`${path} does not declare ${name}`);
    /** @type {string[]} */
    const keys = checker
      .getPropertiesOfType(checker.getTypeAtLocation(declaration))
      .map((key) => key.name);
    return { area: basename(path, '.ts'), name, keys };
  });
}

const english = readLanguageFile(join(localesDir, 'en.json'));
const modules = readModules();
const claimed = new Set(modules.flatMap(({ keys }) => keys));
const unclaimed = Object.keys(english).filter((key) => !claimed.has(key));
if (unclaimed.length > 0) throw new Error(`en.json keys no text module declares: ${unclaimed}`);
rmSync(englishDir, { recursive: true, force: true });
mkdirSync(englishDir);
for (const { area, name, keys } of modules) {
  const messages = Object.fromEntries(keys.map((key) => [key, english[key]]));
  const missing = keys.filter((key) => english[key] === undefined);
  if (missing.length > 0) throw new Error(`en.json lacks ${area} keys: ${missing}`);
  const target = join(englishDir, `${area}.ts`);
  const source = [
    header('en.json'),
    `import type { ModuleMessages } from '../../message-format.js';`,
    `import type { ${name} } from '../../strings/${area}.js';`,
    '',
    `/** The English text of \`src/core/strings/${area}.ts\`, the default it renders with. */`,
    '// prettier-ignore',
    `export const english: ModuleMessages<${name}> = ${JSON.stringify(messages)};`,
    '',
  ].join('\n');
  writeFileSync(target, source);
}
console.log(`Wrote ${modules.length} English text modules in ${englishDir}`);
