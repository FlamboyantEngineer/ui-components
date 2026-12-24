// Reads the hook tables of specs/ (specs/README.md#hooks). `test/global-setup.ts` reads them once a run
// and `test/hooks.ts` checks markup against them, so this module imports nothing from Vitest.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isOneOf } from '../src/utils/is-one-of.js';

const HOOK_KINDS = ['root', 'slot', 'attribute', 'state', 'property'] as const;
export type HookKind = (typeof HOOK_KINDS)[number];

export interface SpecHook {
  hook: string;
  kind: HookKind;
  /** Allowed values for an attribute or state; `null` allows any value. */
  values: string[] | null;
}

export interface SpecHooks {
  name: string;
  hooks: SpecHook[];
}

/** Parses the table under `## Hooks` in a spec. */
export function parseHookTable(name: string, markdown: string): SpecHooks {
  const lines = markdown.split('\n');
  const start = lines.indexOf('## Hooks');
  if (start === -1) return { name, hooks: [] };
  const hooks: SpecHook[] = [];
  const rows = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('#')) break;
    if (line.startsWith('|')) rows.push(line);
  }
  for (const row of rows.slice(2)) {
    const [hookCell = '', kind = '', valuesCell = ''] = row
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    const hook = hookCell.match(/`([^`]+)`/)?.[1];
    if (!hook) continue;
    const values = [...valuesCell.matchAll(/`([^`]+)`/g)].flatMap((match) => match[1] ?? []);
    if (!isOneOf(HOOK_KINDS, kind))
      throw new Error(`${name}: ${hook} has an unknown hook kind "${kind}"`);
    hooks.push({ hook, kind, values: values.length > 0 ? values : null });
  }
  return { name, hooks };
}

/** The hook table of every spec in `specsDir`, named by file name without `.md`. */
export function readSpecHooks(specsDir: string): SpecHooks[] {
  return readdirSync(specsDir)
    .filter((file) => file.endsWith('.md') && file !== 'README.md')
    .map((file) =>
      parseHookTable(file.slice(0, -'.md'.length), readFileSync(join(specsDir, file), 'utf8')),
    );
}
