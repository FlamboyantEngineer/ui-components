// `ui-components-tooling lint-oxlint [--prune | --update]`: runs Oxlint with the repository's
// oxlint.config.mjs and holds it to oxlint-baseline.json (specs/TOOLING.md, UIC-TOOLING-2.5).
//
// The baseline counts the findings each file had when a rule was adopted, by file and rule. A file
// that gains a finding fails, and so does a baseline entry that no longer matches, so the baseline
// only shrinks: `--prune` lowers each entry to what is left after a fix. `--update` rewrites it from
// the current findings and is only for adopting a rule, which review then sees in the diff.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { compareBaseline, countFindings, ruleName } from './lib/oxlint-baseline.mjs';
import { flag, reportProblems, root } from './lib/script.mjs';

const BASELINE = 'oxlint-baseline.json';
const CONFIG = 'oxlint.config.mjs';

/**
 * @typedef {import('./lib/oxlint-baseline.mjs').Diagnostic} Diagnostic
 * @typedef {import('./lib/oxlint-baseline.mjs').Baseline} Baseline
 */

/** Runs Oxlint on the repository and returns its findings. */
function lint() {
  const require = createRequire(join(root, 'package.json'));
  const oxlint = join(require.resolve('oxlint/package.json'), '..', 'bin', 'oxlint');
  const result = spawnSync(process.execPath, [oxlint, '-c', CONFIG, '-f', 'json', '.'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 1 << 30,
  });
  const start = result.stdout.indexOf('{');
  if (start === -1) {
    console.error(result.stdout, result.stderr);
    console.error('Oxlint printed no findings report.');
    process.exit(1);
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Oxlint's JSON reporter prints this report shape
  return /** @type {{ diagnostics: Diagnostic[] }} */ (JSON.parse(result.stdout.slice(start)))
    .diagnostics;
}

/** @param {Diagnostic} diagnostic */
function describe(diagnostic) {
  const span = diagnostic.labels?.[0]?.span;
  const at = span ? `:${span.line}:${span.column}` : '';
  return `${diagnostic.filename}${at} ${ruleName(diagnostic.code) ?? 'oxlint'}: ${diagnostic.message}`;
}

function main() {
  const diagnostics = lint();
  const counts = countFindings(diagnostics);
  const path = join(root, BASELINE);
  /** @type {Baseline} */
  const baseline = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const write = (/** @type {Baseline} */ next) =>
    writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`);

  if (flag('update')) {
    write(counts);
    console.log(`Wrote ${BASELINE}: ${diagnostics.length} findings held.`);
    return;
  }
  const { added, stale, pruned } = compareBaseline(counts, baseline);
  if (flag('prune')) write(pruned);

  const unruled = diagnostics.filter((diagnostic) => ruleName(diagnostic.code) === null);
  const problems = [
    ...unruled.map(describe),
    ...added.flatMap(({ file, rule, allowed, found }) => [
      `${file} ${rule}: ${found} findings, ${allowed} held in ${BASELINE}`,
      ...diagnostics
        .filter((diagnostic) => diagnostic.filename === file && ruleName(diagnostic.code) === rule)
        .map((diagnostic) => `  ${describe(diagnostic)}`),
    ]),
    ...(flag('prune')
      ? []
      : stale.map(
          ({ file, rule, allowed, found }) =>
            `${file} ${rule}: ${BASELINE} holds ${allowed}, ${found} left; prune it`,
        )),
  ];
  const held = Object.values(pruned).reduce(
    (sum, rules) => sum + Object.values(rules).reduce((total, count) => total + count, 0),
    0,
  );
  reportProblems(problems, {
    heading: 'Oxlint found new findings or a baseline that no longer matches',
    hint: [
      'Fix a new finding: the agent instructions (AGENTS.md) say how. A rule that does not fit a line',
      'takes `// oxlint-disable-next-line <rule> -- <reason>`, which review reads.',
      `After fixing a held finding, run \`npm run lint:oxlint -- --prune\` to lower ${BASELINE}.`,
    ].join('\n'),
    success: `Oxlint: no new findings (${held} held in ${BASELINE}).`,
  });
}

main();
