// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { requireDefined } from '../src/utils/require-defined.js';

const dirs: string[] = [];
const bin = join(process.cwd(), 'tooling', 'bin.mjs');
const CONFIG = "export default { specs: { prefix: 'UIC', hookPrefix: 'ui' } };\n";

/** Runs the checker in a scratch repository. */
function run(dir: string) {
  return spawnSync('node', [bin, 'check-specs'], { cwd: dir, encoding: 'utf8' });
}

function requirement(id: string) {
  return [
    `### ${id} - Sample`,
    '',
    'Statement.',
    '',
    'Implementation: `src/sample.ts`',
    'Verification: `src/sample.test.ts`',
    '',
  ];
}

/** Runs the checker on one spec, in a scratch repository whose test names every ID. */
function check(headings: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'ui-specs-'));
  dirs.push(dir);
  for (const sub of ['specs', 'src']) mkdirSync(join(dir, sub), { recursive: true });
  writeFileSync(join(dir, 'tooling.config.mjs'), CONFIG);
  const lines = ['# Sample', ''];
  for (const heading of headings) {
    lines.push(...(heading.startsWith('## ') ? [heading, ''] : requirement(heading)));
  }
  writeFileSync(join(dir, 'specs/SAMPLE.md'), lines.join('\n'));
  writeFileSync(join(dir, 'src/sample.ts'), '');
  writeFileSync(join(dir, 'src/sample.test.ts'), `// ${headings.join(' ')}\n`);
  return run(dir);
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const styled = (css: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'ui-specs-'));
  dirs.push(dir);
  for (const sub of ['specs', 'src', 'labs/reference']) {
    mkdirSync(join(dir, sub), { recursive: true });
  }
  writeFileSync(join(dir, 'tooling.config.mjs'), CONFIG);
  const spec = [
    '# Sample',
    '',
    '## UIC-SAMPLE-1 - First',
    '',
    ...requirement('UIC-SAMPLE-1.1'),
    '## Hooks',
    '',
    '| Hook | Kind | Values | Description |',
    '| --- | --- | --- | --- |',
    '| `ui-sample` | root | | The root. |',
    '| `--ui-sample-width` | property | | Its width. |',
    '',
  ];
  writeFileSync(join(dir, 'specs/SAMPLE.md'), spec.join('\n'));
  writeFileSync(join(dir, 'src/sample.ts'), '');
  writeFileSync(join(dir, 'src/sample.test.ts'), '// UIC-SAMPLE-1.1\n');
  writeFileSync(join(dir, 'labs/reference/sample.css'), css);
  return run(dir);
};

const exported = (index: string) => {
  const result = check(['## UIC-SAMPLE-1 - First', 'UIC-SAMPLE-1.1']);
  const dir = requireDefined(dirs.at(-1));
  mkdirSync(join(dir, 'src/utils'));
  for (const name of ['shared', 'internal']) writeFileSync(join(dir, `src/utils/${name}.ts`), '');
  writeFileSync(join(dir, 'src/utils/index.ts'), index);
  expect(result.status).toBe(0);
  return run(dir);
};

describe('check-specs', () => {
  it('accepts requirements numbered from 1 under ascending groups', () => {
    const result = check([
      '## UIC-SAMPLE-1 - First',
      'UIC-SAMPLE-1.1',
      'UIC-SAMPLE-1.2',
      '## UIC-SAMPLE-3 - Third',
      'UIC-SAMPLE-3.1',
    ]);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('rejects a requirement outside its group, a gap, a reordering and a descending group', () => {
    const result = check([
      '## UIC-SAMPLE-2 - Second',
      'UIC-SAMPLE-2.1',
      'UIC-SAMPLE-2.3',
      'UIC-SAMPLE-2.2',
      'UIC-SAMPLE-4.1',
      '## UIC-SAMPLE-1 - First',
      'UIC-SAMPLE-1.1',
    ]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('UIC-SAMPLE-2.3 follows .1');
    expect(result.stderr).toContain('UIC-SAMPLE-2.2 follows .3');
    expect(result.stderr).toContain(
      'UIC-SAMPLE-4.1 is not under its group heading ## UIC-SAMPLE-4',
    );
    expect(result.stderr).toContain('group UIC-SAMPLE-1 comes after group 2');
  });

  it('requires the reference stylesheet to read each measured property hook', () => {
    expect(styled('.ui-sample { width: var(--ui-sample-width); }').stderr).toBe('');
    expect(styled('.ui-sample { width: 10px; }').stderr).toContain(
      'labs/reference/ never reads --ui-sample-width (declared in specs/SAMPLE.md)',
    );
  });

  it('requires a requirement naming each util the package exports, not internal helpers', () => {
    const unnamed = exported("export { share } from './shared.js';\n");
    expect(unnamed.status).toBe(1);
    expect(unnamed.stderr).toContain(
      'src/utils/shared.ts is exported by src/utils/index.ts but is not the Implementation: of any spec requirement',
    );
    expect(unnamed.stderr).not.toContain('internal');
    expect(exported("export { sample } from '../sample.js';\n").status).toBe(0);
  });

  it('rejects links to missing specs and headings in specs and docs, and nothing in code', () => {
    const result = check(['## UIC-SAMPLE-1 - First', 'UIC-SAMPLE-1.1']);
    expect(result.status).toBe(0);
    const dir = requireDefined(dirs.at(-1));
    mkdirSync(join(dir, 'docs'));
    writeFileSync(
      join(dir, 'docs/GUIDE.md'),
      [
        '# Guide',
        '',
        'See [the sample](../specs/SAMPLE.md#uic-sample-11---sample) and [first](../specs/SAMPLE.md#uic-sample-1---first).',
        'Also [gone](../specs/GONE.md), [renamed](../specs/SAMPLE.md#uic-sample-9---gone) and [here](#guide).',
        'Code is not a link: `[x](NOPE.md)`, nor [external](https://example.com/NOPE.md).',
        '',
      ].join('\n'),
    );
    const linked = run(dir);
    expect(linked.status).toBe(1);
    expect(linked.stderr).toContain(
      'docs/GUIDE.md:4: links to ../specs/GONE.md, which does not exist',
    );
    expect(linked.stderr).toContain(
      'docs/GUIDE.md:4: links to #uic-sample-9---gone, which ../specs/SAMPLE.md has no heading for',
    );
    expect(linked.stderr).not.toContain('NOPE');
    expect(linked.stderr).not.toContain(':3:');
    expect(linked.stderr).not.toContain('#guide');
  });

  it('UIC-TOOLING-2.2 checks code headings, encoded anchors and colliding suffixes outside fences', () => {
    check(['## UIC-SAMPLE-1 - First', 'UIC-SAMPLE-1.1']);
    const dir = requireDefined(dirs.at(-1));
    mkdirSync(join(dir, 'docs'));
    writeFileSync(
      join(dir, 'docs/GUIDE.md'),
      [
        '# Using `Café`',
        '## Item',
        '## Item-1',
        '## Item',
        '~~~~md',
        '```',
        '[example](MISSING.md)',
        '~~~',
        '[another example](MISSING.md)',
        '~~~~',
        '[start](#using-caf%C3%A9) [duplicate](#item-2)',
        '[malformed](file%ZZ.md) [after](GONE.md)',
      ].join('\n'),
    );
    const result = run(dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('GUIDE.md:12: invalid percent encoding in file%ZZ.md');
    expect(result.stderr).toContain('GUIDE.md:12: links to GONE.md');
    expect(result.stderr).not.toMatch(/no heading for|MISSING/);
  });

  it('UIC-TOOLING-2.2 reads the ID and hook prefixes from the repository configuration', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ui-specs-'));
    dirs.push(dir);
    for (const sub of ['specs', 'src']) mkdirSync(join(dir, sub), { recursive: true });
    writeFileSync(
      join(dir, 'tooling.config.mjs'),
      "export default { specs: { prefix: 'DOCE', hookPrefix: 'de' } };\n",
    );
    const spec = [
      '# Sample',
      '',
      '## DOCE-SAMPLE-1 - First',
      '',
      ...requirement('DOCE-SAMPLE-1.1'),
      '## UIC-SAMPLE-2 - Foreign',
      '',
      '## Hooks',
      '',
      '| Hook | Kind | Values | Description |',
      '| --- | --- | --- | --- |',
      '| `ui-sample` | root | | The root. |',
      '',
    ];
    writeFileSync(join(dir, 'specs/SAMPLE.md'), spec.join('\n'));
    writeFileSync(join(dir, 'src/sample.ts'), '');
    writeFileSync(join(dir, 'src/sample.test.ts'), '// DOCE-SAMPLE-1.1\n');
    const result = run(dir);
    expect(result.status).toBe(1);
    expect(result.stderr).not.toContain('DOCE-SAMPLE-1.1');
    expect(result.stderr).toContain('root hook ui-sample must match de-<component>');
  });

  it('UIC-TOOLING-2.2 does not count a longer ID as naming the requirement', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ui-specs-'));
    dirs.push(dir);
    for (const sub of ['specs', 'src']) mkdirSync(join(dir, sub), { recursive: true });
    writeFileSync(join(dir, 'tooling.config.mjs'), CONFIG);
    writeFileSync(
      join(dir, 'specs/SAMPLE.md'),
      ['# Sample', '', '## UIC-SAMPLE-1 - First', '', ...requirement('UIC-SAMPLE-1.1')].join('\n'),
    );
    writeFileSync(join(dir, 'src/sample.ts'), '');
    writeFileSync(join(dir, 'src/sample.test.ts'), '// UIC-SAMPLE-1.18 UIC-SAMPLE-1.1a\n');
    expect(run(dir).stderr).toContain(
      'UIC-SAMPLE-1.1 is not named by src/sample.test.ts, which its Verification: lists',
    );
    writeFileSync(join(dir, 'src/sample.test.ts'), '// UIC-SAMPLE-1.1, UIC-SAMPLE-1.18\n');
    const named = run(dir);
    expect(named.stderr).not.toContain('is not named by');
    expect(named.stderr).toContain('names UIC-SAMPLE-1.18, which no spec defines');
  });

  it('UIC-TOOLING-2.2 rejects a requirement ID that no spec defines in specs, source and labs', () => {
    const result = check(['## UIC-SAMPLE-1 - First', 'UIC-SAMPLE-1.1']);
    expect(result.status).toBe(0);
    const dir = requireDefined(dirs.at(-1));
    mkdirSync(join(dir, 'labs/src'), { recursive: true });
    // A group name is defined by its group heading.
    writeFileSync(join(dir, 'src/sample.ts'), '// UIC-SAMPLE-1 and UIC-SAMPLE-1.1\n');
    writeFileSync(join(dir, 'labs/src/sample.lab.tsx'), '// UIC-SAMPLE-2.4\n');
    writeFileSync(join(dir, 'specs/OTHER.md'), '# Other\n\nSee UIC-SAMPLE-1.9.\n');
    const { stderr } = run(dir);
    expect(stderr).toContain(
      'labs/src/sample.lab.tsx: names UIC-SAMPLE-2.4, which no spec defines',
    );
    expect(stderr).toContain('specs/OTHER.md: names UIC-SAMPLE-1.9, which no spec defines');
    expect(stderr).not.toContain('src/sample.ts: names');
  });

  it('UIC-TOOLING-2.2 requires a requirement for every library module when configured', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ui-specs-'));
    dirs.push(dir);
    for (const sub of ['specs', 'src/client']) mkdirSync(join(dir, sub), { recursive: true });
    writeFileSync(
      join(dir, 'tooling.config.mjs'),
      "export default { specs: { prefix: 'UIC', everyModuleImplemented: true } };\n",
    );
    writeFileSync(
      join(dir, 'specs/SAMPLE.md'),
      ['# Sample', '', '## UIC-SAMPLE-1 - First', '', ...requirement('UIC-SAMPLE-1.1')].join('\n'),
    );
    for (const name of ['sample.ts', 'client/index.ts', 'client/room.ts']) {
      writeFileSync(join(dir, 'src', name), '');
    }
    writeFileSync(join(dir, 'src/sample.test.ts'), '// UIC-SAMPLE-1.1\n');
    const result = run(dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'src/client/room.ts is not the Implementation: of any spec requirement',
    );
    expect(result.stderr).not.toContain('index.ts');
    expect(result.stderr).not.toContain('src/sample.ts');
  });

  it('UIC-TOOLING-2.2 asks a withdrawn requirement for no implementation and no verification', () => {
    const headings = ['## UIC-SAMPLE-1 - First', 'UIC-SAMPLE-1.1'];
    expect(check(headings).status).toBe(0);
    const dir = requireDefined(dirs.at(-1));
    const headingLines = '# Sample\n\n## UIC-SAMPLE-1 - First\n\n### UIC-SAMPLE-1.1 - Gone\n\n';
    writeFileSync(join(dir, 'specs/SAMPLE.md'), `${headingLines}Withdrawn. The host does it.\n`);
    const withdrawn = run(dir);
    expect(withdrawn.stderr).toBe('');
    expect(withdrawn.status).toBe(0);
    writeFileSync(join(dir, 'specs/SAMPLE.md'), `${headingLines}Withdrawn as a control.\n`);
    const { stderr } = run(dir);
    expect(stderr).toContain('UIC-SAMPLE-1.1 has no Implementation: line');
    expect(stderr).toContain('UIC-SAMPLE-1.1 has no Verification: line');
  });

  it('UIC-TOOLING-2.2 requires every listed test to name the requirement', () => {
    const result = check(['## UIC-SAMPLE-1 - First', 'UIC-SAMPLE-1.1']);
    expect(result.status).toBe(0);
    const dir = requireDefined(dirs.at(-1));
    const file = join(dir, 'specs/SAMPLE.md');
    const listed = 'Verification: `src/sample.test.ts`';
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace(listed, `${listed}, \`src/other.test.ts\``),
    );
    writeFileSync(join(dir, 'src/other.test.ts'), '// UIC-SAMPLE-1\n');
    const partly = run(dir);
    expect(partly.status).toBe(1);
    expect(partly.stderr).toContain(
      'UIC-SAMPLE-1.1 is not named by src/other.test.ts, which its Verification: lists',
    );
    expect(partly.stderr).not.toContain('src/sample.test.ts');
    writeFileSync(join(dir, 'src/other.test.ts'), '// UIC-SAMPLE-1.1\n');
    expect(run(dir).status).toBe(0);
  });

  it('UIC-TOOLING-1.2 fails and names the missing configuration file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ui-specs-'));
    dirs.push(dir);
    const result = run(dir);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('tooling.config.mjs is missing at the repository root');
  });
});
