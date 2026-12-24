// Runs once in Vitest's main process, before any test file: reads the specs' hook tables and hands
// them to every file as plain data (`test/hooks.ts`), and reads them again when watch mode reruns.

import { join } from 'node:path';
import type { TestProject } from 'vitest/node';
import { readSpecHooks, type SpecHooks } from './hook-table.js';

declare module 'vitest' {
  export interface ProvidedContext {
    specHooks: SpecHooks[];
  }
}

/** Vitest calls the export named `setup`. */
export function setup(project: TestProject): void {
  // Vitest runs from the repository root.
  const provideSpecHooks = () =>
    project.provide('specHooks', readSpecHooks(join(process.cwd(), 'specs')));
  provideSpecHooks();
  project.onTestsRerun(provideSpecHooks);
}
