// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ESLint, type Linter } from 'eslint';
import { resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';
import { createBaseConfig } from '../tooling/eslint.mjs';
import { TYPE_AWARE_RULES } from '../tooling/oxlint.mjs';
import { readManifest } from './manifest.js';
import { scratchDir } from './scratch.js';

const repository = process.cwd();
const bin = join(repository, 'tooling', 'bin.mjs');
/** A scratch repository with these files and this tooling.config.mjs body. */
function scratch(config: string, files: Record<string, string>) {
  return scratchDir('ui-tooling', { 'tooling.config.mjs': config, ...files });
}

function run(dir: string, ...args: string[]) {
  return spawnSync(process.execPath, [bin, ...args], { cwd: dir, encoding: 'utf8' });
}

describe('shared tooling', () => {
  it('UIC-TOOLING-1.1 ships the tooling folder and exports its configuration', () => {
    const manifest = readManifest(join(repository, 'package.json'));
    expect(manifest.files).toContain('tooling');
    expect(manifest.exports['./tooling/eslint']).toBe('./tooling/eslint.mjs');
    expect(manifest.exports['./tooling/prettier']).toBe('./tooling/prettier.json');
    expect(manifest.exports['./tooling/oxlint']).toBe('./tooling/oxlint.mjs');
    expect(manifest.bin?.['ui-components-tooling']).toBe('tooling/bin.mjs');
  });

  it('UIC-TOOLING-1.1 keeps library source and tooling apart', () => {
    const rules = pathToFileURL(join(repository, 'scripts', 'structure-rules.mjs')).href;
    const dir = scratch(
      [
        `import { checkComponentStructure } from '${rules}';`,
        'export default { structure: { names: [], rules: checkComponentStructure } };',
        '',
      ].join('\n'),
      {
        'src/sample.ts':
          "export { createBaseConfig } from '@flamboyantengineer/ui-components/tooling/eslint';\n",
        'tooling/probe.mjs':
          "import { useState } from 'react';\nimport '../src/sample.js';\nexport { useState };\n",
        'tooling/ok.mjs': "import { join } from 'node:path';\nexport { join };\n",
      },
    );
    const result = run(dir, 'check-structure');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'src/sample.ts: library source cannot import @flamboyantengineer/ui-components/tooling/eslint',
    );
    expect(result.stderr).toContain('tooling/probe.mjs: tooling cannot import react');
    expect(result.stderr).toContain('tooling/probe.mjs: tooling cannot import ../src/sample.js');
    expect(result.stderr).not.toContain('tooling/ok.mjs');
  });

  it('UIC-TOOLING-1.4 exports the script library by file name', () => {
    const resolvePackage = createRequire(join(repository, 'package.json')).resolve;
    for (const name of ['script', 'npm', 'tar', 'unexported-types', 'imports', 'markdown-links']) {
      expect(resolvePackage(`@flamboyantengineer/ui-components/tooling/lib/${name}.mjs`)).toBe(
        join(repository, 'tooling', 'lib', `${name}.mjs`),
      );
    }
  });

  it('UIC-TOOLING-1.4 declares the types of every script helper it exports', async () => {
    const lib = join(repository, 'tooling', 'lib');
    const helpers = readdirSync(lib).filter((file) => file.endsWith('.mjs'));
    expect(helpers).toContain('imports.mjs');
    for (const helper of helpers) {
      const types = readFileSync(join(lib, helper.replace(/\.mjs$/, '.d.mts')), 'utf8');
      const values: object = await import(pathToFileURL(join(lib, helper)).href);
      for (const name of Object.keys(values))
        expect(types, `${helper}: ${name}`).toMatch(new RegExp(`\\bexport [^;(]*\\b${name}\\b`));
    }
  });

  it('UIC-TOOLING-1.2 UIC-TOOLING-2.3 runs the repository rules from its configuration', () => {
    const dir = scratch(
      [
        'export default {',
        '  structure: { names: [], rules: ({ root }) => [`own rule at ${root.length > 0}`] },',
        '};',
        '',
      ].join('\n'),
      { 'src/sample.ts': 'export const sample = 1;\n' },
    );
    const result = run(dir, 'check-structure');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('own rule at true');
  });

  it('UIC-TOOLING-1.3 prints the usage for a missing or unknown command', () => {
    for (const args of [[], ['check-everything']]) {
      const result = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain(
        'Usage: ui-components-tooling <check-exports | check-references | check-specs | check-structure | lint-oxlint | mutation-freshness>',
      );
    }
  });

  it('UIC-TOOLING-1.3 keeps the tools it loads out of the package peers', () => {
    const manifest = readManifest(join(repository, 'package.json'));
    const tools = ['@eslint/js', 'eslint', 'eslint-plugin-simple-import-sort', 'globals'];
    const oxlint = ['@cloudflare/oxlint-config', '@oxlint/plugins', 'eslint-plugin-playwright'];
    for (const name of [
      ...tools,
      ...oxlint,
      'oxlint',
      'tsrs',
      'prettier',
      'typescript',
      'typescript-eslint',
    ]) {
      expect(manifest.peerDependencies[name], name).toBeUndefined();
      expect(manifest.devDependencies[name], name).toBeDefined();
    }
    expect(manifest.devDependencies['@oxlint/plugins']).toBe(manifest.devDependencies.oxlint);
  });

  it('UIC-TOOLING-2.3 enforces names, re-exports, layers and cycles', () => {
    const config = [
      'export default {',
      '  structure: {',
      "    names: ['src'],",
      '    layers: {',
      '      protocol: { imports: [], browser: true },',
      "      client: { imports: ['protocol'], browser: true },",
      "      server: { imports: ['protocol'] },",
      '    },',
      '  },',
      '};',
      '',
    ].join('\n');
    const dir = scratch(config, {
      'src/BadName.ts': 'export const bad = 1;\n',
      'src/index.ts': "export { bad } from './BadName.js';\nexport const extra = 1;\n",
      'src/protocol/codec.ts':
        "import { readFileSync } from 'node:fs';\nexport { readFileSync };\n",
      'src/client/provider.ts': "import { start } from '../server/room.js';\nexport { start };\n",
      'src/server/room.ts': "import { cwd } from 'node:process';\nexport const start = cwd;\n",
      'src/server/outside.ts': "export { x } from '../../test/fixture.js';\n",
      'src/client/lazy.ts': "export const load = () => import('../server/room.js');\n",
      'src/client/file.ts': "export const read = () => import('node:fs');\n",
      'src/a.ts': "import { b } from './b.js';\nexport const a = b;\n",
      'src/b.ts': "import { a } from './a.js';\nexport const b = () => a;\n",
      'src/types-a.ts': "export type A = import('./types-b.js').B;\n",
      'src/types-b.ts': "import type { A } from './types-a.js';\nexport type B = A | 1;\n",
    });
    const result = run(dir, 'check-structure');
    expect(result.status).toBe(1);
    const problems = result.stderr;
    expect(problems).toContain('src/BadName.ts: file and directory names are kebab-case');
    expect(problems).toContain('src/index.ts: an index.ts only re-exports with export … from');
    expect(problems).toContain(
      'src/protocol/codec.ts: protocol/ runs in a browser and cannot import node:fs',
    );
    expect(problems).toContain('src/client/provider.ts: client/ cannot import server/');
    expect(problems).toContain('src/client/lazy.ts: client/ cannot import server/');
    expect(problems).toContain(
      'src/client/file.ts: client/ runs in a browser and cannot import node:fs',
    );
    expect(problems).not.toContain('src/server/room.ts');
    expect(problems).toContain(
      'src/server/outside.ts: library source cannot import ../../test/fixture.js',
    );
    expect(problems).toContain('import cycle: src/a.ts, src/b.ts');
    expect(problems).not.toContain('types-a');

    const withTypes = config.replace("names: ['src'],", "names: ['src'], typeImportCycles: true,");
    writeFileSync(join(dir, 'tooling.config.mjs'), withTypes);
    expect(run(dir, 'check-structure').stderr).toContain(
      'import cycle: src/types-a.ts, src/types-b.ts',
    );
  });

  it('UIC-TOOLING-2.3 reports only cycles across the configured directories', () => {
    const dir = scratch(
      "export default { structure: { names: [], cyclesAcross: 'src/components' } };\n",
      {
        'src/components/one/one.ts': "import { two } from './two.js';\nexport const one = two;\n",
        'src/components/one/two.ts':
          "import { one } from './one.js';\nexport const two = () => one;\n",
        'src/components/avatar/avatar.ts':
          "import { card } from '../card/card.js';\nexport const avatar = card;\n",
        'src/components/card/card.ts':
          "import { avatar } from '../avatar/avatar.js';\nexport const card = () => avatar;\n",
      },
    );
    const result = run(dir, 'check-structure');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'import cycle across src/components: src/components/avatar/avatar.ts, src/components/card/card.ts',
    );
    expect(result.stderr).not.toContain('one/one.ts');
  });

  it('UIC-TOOLING-2.4 reports exports nothing outside their file uses, and drops them', () => {
    const dir = scratch('export default { exports: { entries: [] } };\n', {
      'package.json': JSON.stringify({
        type: 'module',
        exports: {
          '.': { types: './dist/index.d.ts', import: './dist/index.js' },
          './*': './dist/components/*/index.js',
        },
      }),
      'tsconfig.json': JSON.stringify({
        compilerOptions: {
          module: 'nodenext',
          strict: true,
          skipLibCheck: true,
          lib: ['es2022'],
          types: [],
        },
        include: ['src'],
      }),
      'src/index.ts':
        "export { make } from './maker.js';\nexport * as tables from './tables.js';\nexport { label } from './format.js';\n",
      'src/maker.ts': [
        "import { shape } from './shape.js';",
        'export interface Options { size: number }',
        'export const helper = (options: Options) => options.size;',
        'export const unused = 1;',
        'export const make = () => shape(helper({ size: 1 }));',
        '',
      ].join('\n'),
      'src/shape.ts': [
        'export interface Shape { size: number }',
        'export const shape = (size: number): Shape => ({ size });',
        'export const tested = 2;',
        'export const local = 3;',
        'export const twice = () => local;',
        '',
      ].join('\n'),
      'src/shape.test.ts': "import { tested } from './shape.js';\nvoid tested;\n",
      'src/tables.ts': 'export const table = 1;\n',
      'src/format.ts': [
        'export function format(value: number): string;',
        'export function format(value: string): string;',
        'export function format(value: number | string) { return String(value); }',
        "export const { label, count } = { label: 'Total', count: 3 };",
        'void format(count);',
        '',
      ].join('\n'),
      'src/components/editor/rich/index.ts': 'export const rich = 1;\n',
      'labs/same-name.ts': 'const helper = 1;\nvoid helper;\n',
      'labs/build/bundle.js': "import { unused } from '../../src/maker.js';\nvoid unused;\n",
      'scripts/probe.mjs': "import { twice as run } from '../src/shape.js';\nrun();\n",
    });
    symlinkSync(join(repository, 'node_modules'), join(dir, 'node_modules'), 'dir');
    symlinkSync('old-bundle.js', join(dir, 'labs', 'build', 'old-output.js'), 'file');
    const result = run(dir, 'check-exports');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'src/maker.ts:3: helper is used only in this file; drop its export',
    );
    expect(result.stderr).toContain(
      'src/maker.ts:4: unused is exported and used nowhere; delete it',
    );
    expect(result.stderr).toContain('src/shape.ts:4: local is used only in this file');
    expect(result.stderr).toContain('src/maker.ts:2: Options is used only in this file');
    // Shape names the type make infers through another module; tables is a namespace export.
    for (const used of ['Shape', 'shape', 'tested', 'make', 'table', 'twice', 'rich']) {
      expect(result.stderr).not.toContain(` ${used} is`);
    }

    const fixed = run(dir, 'check-exports', '--fix');
    const formatted = readFileSync(join(dir, 'src', 'format.ts'), 'utf8');
    expect(formatted).not.toContain('export function format');
    expect(formatted).toContain('export const { label, count }');
    expect(fixed.stderr).toContain('count is used only in this file');
    expect(readFileSync(join(dir, 'src', 'maker.ts'), 'utf8')).toContain(
      'const helper = (options: Options)',
    );
    expect(readFileSync(join(dir, 'src', 'maker.ts'), 'utf8')).toContain('export const unused');
  });

  it('UIC-TOOLING-3.1 gives every repository the shared rules and lets it allow components', async () => {
    const eslint = new ESLint({ cwd: repository });
    const source: Linter.Config = await eslint.calculateConfigForFile('src/core/props.ts');
    expect(source.rules?.['max-lines-per-function']).toEqual([
      2,
      { max: 80, skipBlankLines: true, skipComments: true },
    ]);
    expect(source.rules?.['simple-import-sort/imports']).toEqual([
      2,
      { groups: [[String.raw`^\u0000`, '^node:', String.raw`^@?\w`, '^']] },
    ]);
    const script: Linter.Config = await eslint.calculateConfigForFile('tooling/bin.mjs');
    expect(script.languageOptions?.globals).toHaveProperty('process');

    const naming = (components: boolean) => {
      const configs = createBaseConfig({
        name: 'sample',
        tsconfigRootDir: repository,
        typedFiles: ['src/**/*.ts'],
        sourceFiles: ['src/**/*.ts'],
        nodeFiles: ['scripts/**/*.mjs'],
        components,
      });
      const rule = configs.find((config) => config.name === 'sample/source')?.rules?.[
        '@typescript-eslint/naming-convention'
      ];
      const options: unknown[] = Array.isArray(rule) ? rule : [];
      return options.find(
        (option): option is { selector: 'function'; format: string[] } =>
          typeof option === 'object' &&
          option !== null &&
          'selector' in option &&
          option.selector === 'function' &&
          'format' in option &&
          Array.isArray(option.format),
      );
    };
    expect(naming(false)?.format).toEqual(['camelCase']);
    expect(naming(true)?.format).toEqual(['camelCase', 'PascalCase']);
  });

  it('UIC-TOOLING-3.1 runs the type-aware rules unless Oxlint runs them, with the same options', async () => {
    const typed = (typeAware?: boolean) =>
      createBaseConfig({
        name: 'sample',
        tsconfigRootDir: repository,
        typedFiles: ['src/**/*.ts'],
        sourceFiles: ['src/**/*.ts'],
        nodeFiles: ['scripts/**/*.mjs'],
        typeAware,
      }).filter((config) => config.name === 'sample/typescript/type-aware');
    const [typeAware] = typed();
    expect(typed()).toHaveLength(1);
    expect(typeAware?.files).toEqual(['src/**/*.ts']);
    expect(typeAware?.languageOptions?.parserOptions).toEqual({
      projectService: true,
      tsconfigRootDir: repository,
    });
    // Oxlint's copies, by their Oxlint names, carry the options ESLint gives them.
    expect(
      Object.fromEntries(
        Object.entries(typeAware?.rules ?? {}).map(([rule, setting]) => [
          rule.replace(/^@typescript-eslint\//, 'typescript/'),
          setting,
        ]),
      ),
    ).toEqual(TYPE_AWARE_RULES);
    expect(typed(false)).toEqual([]);
    // This repository's ESLint reads no types and runs none of them: Oxlint does.
    const source: Linter.Config = await new ESLint({ cwd: repository }).calculateConfigForFile(
      'src/core/props.ts',
    );
    expect(source.languageOptions?.parserOptions).not.toHaveProperty('projectService');
    expect(Object.keys(source.rules ?? {})).not.toContain(
      '@typescript-eslint/no-floating-promises',
    );
  });

  it('UIC-TOOLING-3.2 resolves the shared Prettier options through the repository file', async () => {
    expect(JSON.parse(readFileSync(join(repository, '.prettierrc.json'), 'utf8'))).toBe(
      './tooling/prettier.json',
    );
    const options = await resolveConfig(join(repository, 'src', 'index.ts'));
    expect(options).toEqual(
      JSON.parse(readFileSync(join(repository, 'tooling', 'prettier.json'), 'utf8')),
    );
  });
});
