// @vitest-environment node
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  bundleConsumer as bundle,
  installPackedConsumer,
} from '../scripts/lib/consumer-bundle.mjs';
import { glyphPathEntries } from './glyph-paths.js';

const root = process.cwd();
const cssImport = "import '@flamboyantengineer/ui-components/reference.css';";

// Packing takes seconds, so the cases share one installed consumer; each build has its own `name`.
let consumer = '';
let installed = '';

beforeAll(() => {
  for (const file of ['dist/index.js', 'labs/build/reference.css']) {
    if (!existsSync(join(root, file))) {
      throw new Error(`Missing ${file}; run npm run build:package before this test`);
    }
  }
  consumer = mkdtempSync(join(tmpdir(), 'ui-package-bundle-'));
  installed = installPackedConsumer(consumer);
}, 120_000);

afterAll(() => {
  if (consumer) rmSync(consumer, { recursive: true, force: true });
}, 120_000);

it('UIC-LABS-1.6 UIC-HOOKS-3.1 retains the exported CSS in production while removing unused JavaScript', async () => {
  // Real production compilations need more time than a DOM unit test.
  const { code: cssOnly } = await bundle(consumer, cssImport, { name: 'css-only' });
  expect(cssOnly).toContain('.ui-button');
  expect(cssOnly).toContain('@layer ui-reference');

  const { code: withGlyph } = await bundle(
    consumer,
    `${cssImport}
import { PlusGlyph } from '@flamboyantengineer/ui-components';
globalThis.selectedGlyph = PlusGlyph;`,
    { name: 'with-glyph' },
  );
  expect(withGlyph).toContain('.ui-button');
  expect(withGlyph).toContain('@layer ui-reference');
  expect(
    glyphPathEntries.filter(([, path]) => withGlyph.includes(path)).map(([name]) => name),
  ).toEqual(['plusPath']);

  // The identical consumer must reproduce the bug when only the packed metadata changes.
  const manifestPath = join(installed, 'package.json');
  const manifestText = readFileSync(manifestPath, 'utf8');
  const manifest: unknown = JSON.parse(manifestText);
  if (typeof manifest !== 'object' || manifest === null) throw new TypeError('No manifest');
  writeFileSync(manifestPath, JSON.stringify({ ...manifest, sideEffects: false }));
  try {
    const { code: withoutCssEffects } = await bundle(consumer, cssImport, {
      name: 'without-css-effects',
    });
    expect(withoutCssEffects).not.toContain('.ui-button');
    expect(withoutCssEffects).not.toContain('@layer ui-reference');
  } finally {
    writeFileSync(manifestPath, manifestText);
  }
}, 120_000);

it('UIC-LABS-1.9 emits self-hosted fonts only when fonts.css is explicitly imported in a production consumer', async () => {
  // Two real production compilations outlive the default DOM test timeout.
  const without = await bundle(consumer, cssImport, { name: 'without-fonts' });
  expect(without.code).not.toContain('@font-face');
  expect(
    readdirSync(join(consumer, 'output/without-fonts')).filter((file) => file.endsWith('.woff2')),
  ).toEqual([]);
  const withFonts = await bundle(
    consumer,
    `${cssImport}\nimport '@flamboyantengineer/ui-components/fonts.css';`,
    { name: 'with-fonts' },
  );
  expect(withFonts.code).toContain('@font-face');
  expect(withFonts.code).toContain('Geist Mono');
  expect(withFonts.code).toContain('.ui-button');
  const fonts = readdirSync(join(consumer, 'output/with-fonts')).filter((file) =>
    file.endsWith('.woff2'),
  );
  expect(fonts.length).toBeGreaterThanOrEqual(4);
  for (const font of fonts) {
    expect(
      readFileSync(join(consumer, 'output/with-fonts', font))
        .subarray(0, 4)
        .toString(),
    ).toBe('wOF2');
  }
}, 120_000);

it('UIC-COMMENT-THREAD-3.5 leaves Markdown out of ordinary threads and loads it for formatted replies', async () => {
  const entry = '@flamboyantengineer/ui-components/comment-thread';
  for (const formatted of [false, true]) {
    const { chunks } = await bundle(
      consumer,
      `import { CommentThread } from '${entry}';
         import { CommentThreadReply } from '${formatted ? `${entry}/formatted` : entry}';
         globalThis.components = [CommentThread, CommentThreadReply];`,
      { name: formatted ? 'formatted' : 'plain' },
    );
    const modules = chunks.flatMap((chunk) => chunk.modules);
    expect(modules.some(({ name }) => name.includes('/components/markdown/'))).toBe(formatted);
  }
}, 120_000);
