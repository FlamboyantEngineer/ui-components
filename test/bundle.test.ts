// @vitest-environment node
import { globSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { glyphPathEntries } from './glyph-paths.js';

/** The production bundle of `contents`, with the modules it is made of. */
function bundle(contents: string) {
  return build({
    stdin: { contents, resolveDir: process.cwd(), loader: 'ts' },
    bundle: true,
    write: false,
    minify: true,
    format: 'esm',
    platform: 'browser',
    external: ['react', 'react-dom', 'react/*', 'react-dom/*'],
    define: { 'process.env.NODE_ENV': '"production"' },
    metafile: true,
  });
}

/** The built-in glyph paths a bundle of `contents` keeps, by export name. */
async function retainedIcons(contents: string) {
  const result = await bundle(contents);
  const output = result.outputFiles.map((file) => file.text).join('\n');
  return glyphPathEntries.filter(([, path]) => output.includes(path)).map(([name]) => name);
}

/** The library's modules that a bundle of `contents` holds code of. */
async function retainedModules(contents: string) {
  const { metafile } = await bundle(contents);
  return Object.values(metafile.outputs).flatMap(({ inputs }) =>
    Object.entries(inputs).flatMap(([path, { bytesInOutput }]) =>
      bytesInOutput > 0 && path.startsWith('src/') ? [path] : [],
    ),
  );
}

describe('component tree shaking', () => {
  it('UIC-HOOKS-3.1 marks every component memoized at the top of its module as removable', () => {
    const unmarked = globSync('src/**/*.{ts,tsx}').filter(
      (path) =>
        !path.includes('.test.') &&
        /^(?:export )?const .*= memo[(<]/m.test(readFileSync(path, 'utf8')),
    );
    expect(unmarked).toEqual([]);
  });

  it.each(['multi-date-field/index.ts', 'relative-date-field/index.ts'])(
    'UIC-HOOKS-3.1 leaves the date-time field out of a bundle of %s',
    async (entry) => {
      const modules = await retainedModules(`export * from './src/components/${entry}'`);
      expect(modules).toContain('src/components/date-time-field/calendar-grid.tsx');
      expect(modules).not.toContain('src/components/date-time-field/date-time-pickers.tsx');
    },
  );

  it.each(['masked-text-field', 'inline-edit', 'dialog'])(
    'UIC-HOOKS-3.1 UIC-TEXT-FIELD-5.1 leaves the completion list out of a bundle of %s',
    async (component) => {
      const modules = await retainedModules(
        `export * from './src/components/${component}/index.ts'`,
      );
      expect(modules).toContain('src/components/text-field/plain-text-field.tsx');
      expect(modules.filter((path) => path.includes('/completion-list/'))).toEqual([]);
    },
  );
});

describe('icon tree shaking', () => {
  // Button draws the external-link glyph itself, after the label of a link that opens a new tab
  // (UIC-BUTTON-1.9), so that glyph is the only one a Button keeps.
  it('UIC-ICON-1.1 retains only the glyph Button draws itself for a Button-only entry point', async () => {
    expect(
      await retainedIcons("export { Button } from './src/components/button/index.ts'"),
    ).toEqual(['arrowTopRightOnSquarePath']);
  });

  it('UIC-ICON-1.1 UIC-BUTTON-1.9 retains only the Button default and requested icon through the package root', async () => {
    expect(await retainedIcons("export { Button, PlusGlyph } from './src/index.ts'")).toEqual([
      'arrowTopRightOnSquarePath',
      'plusPath',
    ]);
  });

  it('UIC-ICON-1.1 retains only the requested glyph without Button through the package root', async () => {
    expect(await retainedIcons("export { PlusGlyph } from './src/index.ts'")).toEqual(['plusPath']);
  });
});
