// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { copyFromRepository, scratchDir } from './scratch.js';

/** Runs the check script with these arguments in a scratch repository, on a stand-in for npm. */
function checkFixture(npm: string) {
  const dir = scratchDir('ui-check-test', { 'tooling/lib/npm.mjs': npm });
  copyFromRepository(dir, ['scripts/check.mjs']);
  const check = (...args: string[]) =>
    spawnSync(process.execPath, [join(dir, 'scripts/check.mjs'), ...args], {
      cwd: dir,
      encoding: 'utf8',
      maxBuffer: 4_000_000,
    });
  return { dir, check };
}

it('UIC-PRIMITIVES-2.1 preserves large failure output and stops before the next check stage', () => {
  const { dir, check } = checkFixture(
    `import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
export function startNpm(args, options) {
  const script = args.at(-1);
  if (script === 'test') writeFileSync('second-stage-started', 'yes');
  const source = script === 'lint'
    ? 'process.stdout.write("x".repeat(2_000_000)); console.log("FAILURE_DETAILS_AT_END"); process.exitCode = 1;'
    : '';
  return spawn(process.execPath, ['-e', source], options);
}
`,
  );

  const result = check();
  expect(result.status).toBe(1);
  expect(result.stdout).toContain('FAILED (exit 1)  lint');
  expect(result.stdout).toContain('FAILURE_DETAILS_AT_END');
  expect(result.stdout).toContain('lint failed.');
  expect(result.stdout).not.toContain('Every check passed.');
  expect(existsSync(join(dir, 'second-stage-started'))).toBe(false);
});

it('UIC-PRIMITIVES-2.1 leaves out the checks named by --skip and refuses a name that is not a check', () => {
  const { check } = checkFixture(
    `import { spawn } from 'node:child_process';
export function startNpm(args, options) {
  return spawn(process.execPath, ['-e', ''], options);
}
`,
  );
  const skipped = check('--skip', 'test');
  expect(skipped.status).toBe(0);
  expect(skipped.stdout).toContain('passed  lint');
  expect(skipped.stdout).not.toContain('passed  test ');
  expect(skipped.stdout).toContain('Every check passed.');

  const unknown = check('--skip', 'tests');
  expect(unknown.status).not.toBe(0);
  expect(unknown.stderr).toContain('--skip names no check: tests');
});
