// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { transformSync } from 'esbuild';
import { expect, it } from 'vitest';

it('UIC-LABS-1.1 scaffolds a buildable lab with a quoted title', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ui-lab-scaffold-'));
  try {
    for (const path of ['scripts/new-lab.mjs', 'scripts/lib', 'bin', 'tooling/lib/script.mjs']) {
      cpSync(path, join(dir, path), { recursive: true });
    }
    for (const name of ['src', 'reference', 'shadcn']) {
      mkdirSync(join(dir, 'labs', name), { recursive: true });
    }
    const title = 'Compare "before" & "after"';
    execFileSync(process.execPath, [
      join(dir, 'scripts/new-lab.mjs'),
      'comparison',
      '--tier',
      'Primitives',
      '--group',
      'Display',
      '--description',
      'Compare two values.',
      '--title',
      title,
    ]);
    const source = readFileSync(join(dir, 'labs/src/comparison.lab.tsx'), 'utf8');
    const { code } = transformSync(source, { loader: 'tsx' });
    expect(code).toContain(title);
    expect(readFileSync(join(dir, 'labs/index.html'), 'utf8')).toContain(
      'Compare &quot;before&quot; &amp; &quot;after&quot;',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
