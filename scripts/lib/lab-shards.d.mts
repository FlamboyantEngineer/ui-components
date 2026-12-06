/** A lab spec file and the titles of its tests. */
export interface LabTest {
  file: string;
  titles: string[];
}

/** The tests one shard runs and their expected seconds. */
export interface Shard {
  seconds: number;
  tests: LabTest[];
}

/** Splits the tests into `count` shards of about equal recorded duration. */
export function planShards(
  tests: LabTest[],
  durations: Record<string, number>,
  count: number,
): Shard[];
/** One line of a Playwright test list naming `test` in `project`. */
export function formatTestListLine(project: string, test: LabTest): string;
/** Seconds per test of each spec file, read from a run's log for `project`. */
export function recordDurations(log: string, project: string): Record<string, number>;
