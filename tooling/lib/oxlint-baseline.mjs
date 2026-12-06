// Oxlint findings held in a baseline by file and rule (specs/TOOLING.md, UIC-TOOLING-2.5), for
// tooling/lint-oxlint.mjs.

/**
 * @typedef {{ filename: string, code?: string, message: string,
 *   labels?: { span: { line: number, column: number } }[] }} Diagnostic
 * @typedef {Record<string, Record<string, number>>} Baseline
 */

/**
 * `unicorn(prefer-at)` as `unicorn/prefer-at`, and a core rule `eslint(curly)` as `curly`.
 * @param {string | undefined} code
 */
export function ruleName(code) {
  const [, plugin, rule] = /^(.+)\((.+)\)$/.exec(code ?? '') ?? [];
  if (plugin === undefined || rule === undefined) return null;
  return plugin === 'eslint' ? rule : `${plugin}/${rule}`;
}

/**
 * Findings counted by file and rule, each list in a stable order.
 * @param {Diagnostic[]} diagnostics
 * @returns {Baseline}
 */
export function countFindings(diagnostics) {
  /** @type {Baseline} */
  const counts = {};
  for (const diagnostic of diagnostics) {
    const rule = ruleName(diagnostic.code);
    if (rule === null) continue;
    const rules = (counts[diagnostic.filename] ??= {});
    rules[rule] = (rules[rule] ?? 0) + 1;
  }
  return sortBaseline(counts);
}

/**
 * The baseline with its files and rules in a stable order.
 * @param {Baseline} baseline
 */
export function sortBaseline(baseline) {
  return Object.fromEntries(
    Object.entries(baseline)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([file, rules]) => [
        file,
        Object.fromEntries(Object.entries(rules).sort(([a], [b]) => a.localeCompare(b))),
      ]),
  );
}

/**
 * Compares the findings with the baseline: `added` lists each file and rule with more findings than
 * it allows, `stale` each entry that allows more than there are, and `pruned` is the baseline lowered
 * to the findings, never raised.
 * @param {Baseline} counts
 * @param {Baseline} baseline
 */
export function compareBaseline(counts, baseline) {
  /** @type {{ file: string, rule: string, allowed: number, found: number }[]} */
  const added = [];
  /** @type {{ file: string, rule: string, allowed: number, found: number }[]} */
  const stale = [];
  /** @type {Baseline} */
  const pruned = {};
  for (const [file, rules] of Object.entries(counts)) {
    for (const [rule, found] of Object.entries(rules)) {
      const allowed = baseline[file]?.[rule] ?? 0;
      if (found > allowed) added.push({ file, rule, allowed, found });
    }
  }
  for (const [file, rules] of Object.entries(baseline)) {
    for (const [rule, allowed] of Object.entries(rules)) {
      const found = counts[file]?.[rule] ?? 0;
      if (found < allowed) stale.push({ file, rule, allowed, found });
      const kept = Math.min(found, allowed);
      if (kept > 0) (pruned[file] ??= {})[rule] = kept;
    }
  }
  return { added, stale, pruned: sortBaseline(pruned) };
}
