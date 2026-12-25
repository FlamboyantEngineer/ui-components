// @vitest-environment node
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';

/** The library's component modules that a bundle of `entry` keeps code of. */
async function bundledModules(entry: string) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    jsx: 'automatic',
    outdir: 'unused',
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    logLevel: 'silent',
  });
  const kept = Object.values(result.metafile.outputs).flatMap((output) =>
    Object.entries(output.inputs).filter(([, { bytesInOutput }]) => bytesInOutput > 0),
  );
  return kept.map(([path]) => path.replace(/^src\/components\//, ''));
}

const actionModules = [
  'context-menu/menu-anchor.ts',
  'dropdown-menu/dropdown-menu.tsx',
  'tabs/tab-menu.tsx',
  'tabs/tab-rename.tsx',
  'tabs/tab-reorder.ts',
  'tabs/use-tab-actions.ts',
];

describe('A list of tabs that are only selected', { timeout: 60_000 }, () => {
  it.each(['emoji-picker/emoji-picker.tsx', 'chat/chat-question.tsx'])(
    'UIC-LABS-1.8 brings no tab menu, renaming or reordering into %s',
    async (entry) => {
      const modules = await bundledModules(`src/components/${entry}`);
      expect(modules).toContain('tabs/tab-list-base.tsx');
      expect(modules.filter((module) => actionModules.includes(module))).toEqual([]);
    },
  );

  it('UIC-LABS-1.8 keeps them in the public list, which may take any of them', async () => {
    expect(await bundledModules('src/components/tabs/index.ts')).toEqual(
      expect.arrayContaining(actionModules),
    );
  });
});
