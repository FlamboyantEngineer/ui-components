import { describe, expect, it } from 'vitest';
import { exportTargetProblems, importableEntries } from '../scripts/lib/package-exports.mjs';

const exportMap = {
  '.': { types: './dist/index.d.ts', import: './dist/index.js' },
  './locales/*.json': './dist/core/locales/*.json',
  './*': { types: './dist/components/*/index.d.ts', import: './dist/components/*/index.js' },
  './button/group': {
    types: './dist/components/button/group.d.ts',
    import: './dist/components/button/group.js',
  },
  './reference.css': './labs/build/reference.css',
};

const complete = [
  'dist/index.d.ts',
  'dist/index.js',
  'dist/core/locales/en.json',
  'src/components/button/index.ts',
  'src/components/rich-text-editor/kit/index.ts',
  'dist/components/button/index.d.ts',
  'dist/components/button/index.js',
  'dist/components/rich-text-editor/kit/index.d.ts',
  'dist/components/rich-text-editor/kit/index.js',
  'dist/components/button/group.d.ts',
  'dist/components/button/group.js',
  'labs/build/reference.css',
];

describe('package exports', () => {
  it('UIC-PRIMITIVES-2.4 accepts a tarball that holds every export target', () => {
    expect(exportTargetProblems(exportMap, new Set(complete))).toEqual([]);
  });

  it('UIC-PRIMITIVES-2.4 names each missing target, component folder and empty pattern', () => {
    const files = new Set(
      complete.filter(
        (file) =>
          file !== 'dist/components/button/group.js' &&
          file !== 'dist/components/rich-text-editor/kit/index.d.ts' &&
          file !== 'dist/core/locales/en.json',
      ),
    );
    expect(exportTargetProblems(exportMap, files)).toEqual([
      'export ./locales/*.json matches no file in the tarball (./dist/core/locales/*.json)',
      'export ./rich-text-editor/kit names dist/components/rich-text-editor/kit/index.d.ts, which is missing',
      'export ./button/group names ./dist/components/button/group.js, which the tarball does not contain',
    ]);
  });

  it('UIC-PRIMITIVES-2.4 imports every JavaScript entry by its package specifier', () => {
    const withTooling = {
      ...exportMap,
      './tooling/eslint': './tooling/eslint.mjs',
      './tooling/build': { default: './tooling/build.cjs' },
      './tooling/lint': { node: { default: './tooling/lint.mjs' } },
      './tooling/prettier': './tooling/prettier.json',
      './conditional-css': { import: './labs/build/reference.css' },
    };
    expect(importableEntries(withTooling, new Set(complete), '@scope/lib')).toEqual([
      '@scope/lib',
      '@scope/lib/button',
      '@scope/lib/rich-text-editor/kit',
      '@scope/lib/button/group',
      '@scope/lib/tooling/eslint',
      '@scope/lib/tooling/build',
      '@scope/lib/tooling/lint',
    ]);
  });
});
