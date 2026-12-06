// `ui-components-tooling mutation-freshness <decide | record | policy>`: the steps of the
// `Mutation freshness` workflow (specs/TOOLING.md, UIC-TOOLING-2.6), with the repository's
// `mutation` settings from tooling.config.mjs.
//
// - `decide` reads Actions run history and writes `action` (`reuse` or `run`) to GITHUB_OUTPUT,
//   with the run it reuses or the reason it must run.
// - `record` turns StrykerJS's JSON report into the result record (an annotation the next `decide`
//   reads), writes the score and the surviving mutants to the job summary and annotates survivors.
//   Pass `--exit-code <status>` with StrykerJS's exit status. It fails on an empty or unreadable
//   report and on a score below the floor.
// - `policy` prints the current policy identifier.

import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from './config.mjs';
import {
  classify,
  decide,
  MAX_AGE_HOURS,
  parseRecord,
  policyId,
  RECORD_TITLE,
  recordFromReport,
} from './lib/mutation-freshness.mjs';
import { option, root } from './lib/script.mjs';

const [subcommand] = process.argv.splice(2, 1);
const config = (await loadConfig(root)).mutation;
if (!config) {
  console.error('tooling.config.mjs has no `mutation` settings.');
  process.exit(1);
}
const { workflow, job, policyFiles, report = 'reports/mutation/mutation.json' } = config;
const policy = policyId(root, policyFiles);

/** One line to the step summary when the job has one, and to the log. */
function summary(markdown) {
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}

function output(name, value) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

/** Escapes a workflow command's message. */
const escape = (text) =>
  text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');

/** The candidate: what the workflow checked out and the branch it targets. */
function candidate() {
  const tree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const event = process.env.GITHUB_EVENT_NAME ?? 'workflow_dispatch';
  const payload = process.env.GITHUB_EVENT_PATH
    ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
    : {};
  const base =
    event === 'pull_request'
      ? payload.pull_request.base.ref
      : event === 'merge_group'
        ? payload.merge_group.base_ref.replace(/^refs\/heads\//, '')
        : (process.env.GITHUB_REF_NAME ?? '');
  const headSha =
    event === 'pull_request'
      ? payload.pull_request.head.sha
      : event === 'merge_group'
        ? payload.merge_group.head_sha
        : sha;
  const pr = event === 'pull_request' ? payload.pull_request.number : null;
  return { tree, sha, event, base, headSha, pr };
}

/** A GitHub REST call with the job's token. */
async function api(path) {
  const response = await fetch(`${process.env.GITHUB_API_URL ?? 'https://api.github.com'}${path}`, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'x-github-api-version': '2022-11-28',
    },
  });
  if (!response.ok) throw new Error(`GitHub ${path}: ${response.status} ${await response.text()}`);
  return response.json();
}

/** Every completed mutation job of the last window, newest first, with its record and scope. */
async function collectEvidence(current) {
  const repo = process.env.GITHUB_REPOSITORY;
  const since = new Date(Date.now() - MAX_AGE_HOURS * 3_600_000).toISOString();
  const runs = [];
  for (let page = 1; ; page += 1) {
    const { workflow_runs: batch } = await api(
      `/repos/${repo}/actions/workflows/${workflow}/runs?status=completed&created=%3E%3D${since}&per_page=100&page=${page}`,
    );
    runs.push(...batch);
    if (batch.length < 100) break;
  }
  const landed = new Map();
  const context = {
    ...current,
    landedTree: async (pr) => {
      if (!landed.has(pr)) {
        const pull = await api(`/repos/${repo}/pulls/${pr}`);
        landed.set(
          pr,
          pull.merged_at && pull.merge_commit_sha
            ? (await api(`/repos/${repo}/git/commits/${pull.merge_commit_sha}`)).tree.sha
            : null,
        );
      }
      return landed.get(pr);
    },
    onBranch: async (sha) => {
      const { status } = await api(`/repos/${repo}/compare/${current.base}...${sha}`);
      return status === 'identical' || status === 'behind';
    },
  };
  const evidence = [];
  for (const run of runs) {
    // Runs that cannot be this candidate's or the target branch's are not read further.
    const pulls = run.pull_requests ?? [];
    const maybe =
      run.head_sha === current.headSha ||
      run.head_branch === current.base ||
      run.event === 'merge_group' ||
      pulls.length === 0 ||
      pulls.some((pull) => pull.base?.ref === current.base);
    if (!maybe) continue;
    const { jobs } = await api(`/repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`);
    const ran = jobs.find(
      (entry) =>
        entry.name === job && (entry.conclusion === 'success' || entry.conclusion === 'failure'),
    );
    if (!ran) continue;
    const annotations = await api(`/repos/${repo}/check-runs/${ran.id}/annotations?per_page=100`);
    const note = annotations.find((annotation) => annotation.title === RECORD_TITLE);
    const record = note ? parseRecord(note.message) : null;
    const scope = await classify({ record, run }, context);
    evidence.push({
      url: run.html_url,
      completedAt: ran.completed_at,
      conclusion: ran.conclusion,
      record,
      scope,
    });
  }
  return evidence;
}

async function decideCommand() {
  const current = candidate();
  const evidence = await collectEvidence(current);
  const decision = decide({ now: new Date().toISOString(), policy, evidence });
  output('action', decision.action);
  output('policy', policy);
  summary(`### Mutation freshness\n`);
  summary(`Policy \`${policy}\`, target branch \`${current.base}\`, tree \`${current.tree}\`.\n`);
  if (decision.action === 'reuse' && decision.evidence?.record) {
    const { record, url, completedAt } = decision.evidence;
    summary(
      `Reused [the StrykerJS run](${url}) that completed at ${completedAt}: score ${record.score} ` +
        `(floor ${record.floor}), ${record.killed} killed, ${record.survived} survived, ` +
        `${record.noCoverage} uncovered. ${decision.reason}.`,
    );
    console.log(
      `::notice title=Mutation freshness::Reused ${url} (score ${record.score}, ${completedAt})`,
    );
  } else {
    summary(`Runs the mutation suite: ${decision.reason}.`);
  }
}

function recordCommand() {
  const current = candidate();
  const exitCode = Number(option('exit-code', '1'));
  const path = join(root, report);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    summary(`The mutation report ${report} is missing or unreadable: ${String(error)}`);
    process.exit(1);
  }
  const { tree, sha, base, event, pr } = current;
  let record;
  try {
    record = recordFromReport(parsed, { policy, tree, sha, base, event, pr, exitCode });
  } catch (error) {
    summary(`The mutation report ${report} is invalid: ${String(error)}`);
    process.exit(1);
  }
  console.log(`::notice title=${RECORD_TITLE}::${escape(JSON.stringify(record))}`);
  const survivors = Object.entries(parsed.files).flatMap(([file, entry]) =>
    entry.mutants
      .filter((mutant) => mutant.status === 'Survived' || mutant.status === 'NoCoverage')
      .map((mutant) => ({ file, ...mutant })),
  );
  summary(`### Mutation run\n`);
  summary(
    `Score **${record.score}** (floor ${record.floor}) on \`${record.sha}\`, policy \`${policy}\`: ` +
      `${record.killed} killed, ${record.timeout} timed out, ${record.survived} survived, ` +
      `${record.noCoverage} uncovered of ${record.total} mutants. StrykerJS exited ${exitCode}.\n`,
  );
  if (survivors.length > 0) {
    summary('| Mutant | Where | Replacement |\n| --- | --- | --- |');
    for (const mutant of survivors) {
      const where = `${mutant.file}:${mutant.location.start.line}:${mutant.location.start.column}`;
      const replacement = (mutant.replacement ?? '')
        .replaceAll('|', String.raw`\|`)
        .replaceAll('\n', ' ');
      summary(`| ${mutant.mutatorName} (${mutant.status}) | \`${where}\` | \`${replacement}\` |`);
    }
  }
  // GitHub shows ten warnings a step; the summary lists every survivor.
  for (const mutant of survivors.slice(0, 10)) {
    const { line, column } = mutant.location.start;
    console.log(
      `::warning file=${mutant.file},line=${line},col=${column},title=Surviving mutant::` +
        escape(`${mutant.mutatorName}: ${mutant.replacement ?? ''} (${mutant.status})`),
    );
  }
  if (!record.passed) {
    summary(
      `\nThe mutation run failed: score ${record.score}, floor ${record.floor}, exit ${exitCode}.`,
    );
    process.exit(1);
  }
}

if (subcommand === 'decide') await decideCommand();
else if (subcommand === 'record') recordCommand();
else if (subcommand === 'policy') console.log(policy);
else {
  console.error('Usage: ui-components-tooling mutation-freshness <decide | record | policy>');
  process.exit(2);
}
