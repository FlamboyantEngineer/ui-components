// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { expect, it } from 'vitest';
import { createFontBundle, FONT_STYLESHEET } from '../scripts/lib/fonts.mjs';
import { readManifest } from './manifest.js';

const checker = join(process.cwd(), 'scripts/check-package.mjs');
const componentStyles =
  '.ui-field[data-density=compact]{} .ui-card[data-density=compact]{} .ui-button{}';

/** A complete packable package small enough to check without building the library. */
function writePackage(directory: string) {
  const write = (file: string, content: string) => {
    const target = join(directory, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  write(
    'package.json',
    JSON.stringify({
      name: 'map-fixture',
      version: '0.0.0',
      type: 'module',
      files: ['dist', 'src', 'bin', 'labs'],
      dependencies: readManifest().dependencies,
      exports: {
        '.': { types: './dist/index.d.ts', import: './dist/index.js' },
        './button': { import: './dist/components/button/index.js' },
        './button/group': { import: './dist/components/button/group.js' },
        './field/menus': { import: './dist/components/field/menus/index.js' },
        './tool': './bin/tool.mjs',
        './skin': { import: './labs/build/reference.css', default: './bin/tool.mjs' },
      },
    }),
  );
  const outputs = {
    'dist/index.js': 'export {};',
    'dist/index.d.ts': 'export {};',
    'dist/testing/index.js': 'export {};',
    'dist/testing/index.d.ts': 'export {};',
    'dist/labs/index.js': 'export {};',
    'dist/labs/index.d.ts': 'export {};',
    'dist/components/button/index.js':
      'export const ButtonGroup = 1, ButtonGroupSeparator = 2, ButtonGroupText = 3;',
    'dist/components/button/group.js': 'export * from "./index.js";',
    'dist/components/field/menus/index.js':
      'export function FieldMenus() {} export const defaultFieldMenu = ["clear", "reset"];',
  };
  for (const [file, content] of Object.entries(outputs)) {
    write(file, `${content}\n//# sourceMappingURL=${basename(file)}.map\n`);
    write(
      `${file}.map`,
      JSON.stringify({
        version: 3,
        file: basename(file),
        names: [],
        mappings: '',
        sources: [relative(dirname(file), 'src/entry.ts').replaceAll('\\', '/'), 'embedded.ts'],
        sourcesContent: [null, 'export {};'],
      }),
    );
  }
  write('src/entry.ts', 'export {};');
  write('bin/serve-labs.mjs', 'export {};');
  write('bin/lab-server.mjs', 'export {};');
  write('bin/tool.mjs', 'export const tool = 1;');
  write('labs/build/reference.css', `@layer ui-reference { ${componentStyles} }`);
  write(
    'labs/build/shadcn.css',
    '@layer ui-shadcn-tokens,ui-reference,ui-shadcn;' +
      `@layer ui-reference { ${componentStyles} }` +
      '@layer ui-shadcn { .ui-tabs__list:not([data-orientation=vertical]) { --ref-accent: var(--primary) } }',
  );
  const fonts = createFontBundle();
  write(FONT_STYLESHEET, fonts.css);
  for (const [file, source] of Object.entries(fonts.files)) {
    const target = join(directory, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
  }
}

function checkPackage(directory: string) {
  return spawnSync(process.execPath, [checker, '--dir', directory], {
    encoding: 'utf8',
    env: {
      ...process.env,
      npm_config_cache: join(directory, 'npm-cache'),
      npm_config_update_notifier: 'false',
    },
  });
}

it('UIC-LABS-1.5 accepts shipped and embedded sources and rejects missing maps and directory sources', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ui-source-map-package-'));
  try {
    writePackage(directory);
    const complete = checkPackage(directory);
    expect(complete.status, complete.stderr).toBe(0);

    rmSync(join(directory, 'dist/index.js.map'));
    rmSync(join(directory, 'dist/index.d.ts.map'));
    writeFileSync(join(directory, 'dist/labs/index.js'), 'export {};');
    writeFileSync(
      join(directory, 'dist/testing/index.d.ts.map'),
      JSON.stringify({
        version: 3,
        names: [],
        mappings: '',
        sources: ['../../src'],
        sourcesContent: 'Not a source text array',
      }),
    );
    const broken = checkPackage(directory);
    expect(broken.status).toBe(1);
    expect(broken.stderr).toContain('dist/index.js links to missing source map dist/index.js.map');
    expect(broken.stderr).toContain(
      'dist/index.d.ts links to missing source map dist/index.d.ts.map',
    );
    expect(broken.stderr).toContain('dist/labs/index.js is missing its source map link');
    expect(broken.stderr).toContain('dist/testing/index.d.ts.map -> ../../src');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}, 30_000);

it('UIC-PRIMITIVES-2.4 checks that a direct string JavaScript export loads from the tarball', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ui-package-tool-'));
  try {
    writePackage(directory);
    writeFileSync(join(directory, 'bin/tool.mjs'), 'throw new Error("Tool could not load");');
    const broken = checkPackage(directory);
    expect(broken.status).toBe(1);
    expect(broken.stderr).toContain('Unable to import map-fixture/tool');
    expect(broken.stderr).toContain('Tool could not load');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}, 30_000);
