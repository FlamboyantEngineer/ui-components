import type { CallbackResult } from '../../core/props.js';
// The registrations of one unsaved changes guard (specs/UNSAVED-CHANGES-GUARD.md).

/** An action a registration runs when the reader saves or discards; a promise keeps it pending. */
export type UnsavedChangesAction = () => CallbackResult;

/** One registered source of changes, or a nested guard standing for its own sources. */
export interface UnsavedChangesEntry {
  isDirty: boolean;
  /** What the source is called in the confirmation's list. */
  labels: readonly string[];
  onSave?: UnsavedChangesAction | undefined;
  onDiscard?: UnsavedChangesAction | undefined;
}

/** Where a guard's registrations stand together. */
export interface UnsavedChangesSummary {
  isDirty: boolean;
  /** The labels of the dirty sources, in registration order. */
  labels: readonly string[];
  /** Every dirty source can save. */
  canSave: boolean;
  /** Some dirty source has its own discard, so a Discard has work to do. */
  canDiscard: boolean;
}

export interface UnsavedChangesStore {
  /** Adds or replaces the registration under `key`. */
  set(key: string, entry: UnsavedChangesEntry): void;
  /** Removes the registration under `key`, and only it. */
  delete(key: string): void;
  /** The same object until the summary changes. */
  getSummary: () => UnsavedChangesSummary;
  subscribe: (listener: () => void) => () => void;
  /**
   * Saves every dirty source, one after another; rejects with the first failure, or with an error
   * `isUnsavable` recognizes at a dirty source that cannot save.
   */
  save: () => Promise<void>;
  /** Discards every dirty source, one after another. */
  discard: () => Promise<void>;
}

interface Registry {
  entries: ReadonlyMap<string, UnsavedChangesEntry>;
  version: number;
}

const unsavable = Symbol('unsavable');

/** Whether Save stopped at a dirty source without `onSave`; nothing after it ran. */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- any thrown value may be asked about; only the marked ones match.
export function isUnsavable(error: unknown): boolean {
  return error instanceof Error && error.cause === unsavable;
}

const cleanSummary: UnsavedChangesSummary = {
  isDirty: false,
  labels: [],
  canSave: false,
  canDiscard: false,
};

function summarize(entries: readonly UnsavedChangesEntry[]): UnsavedChangesSummary {
  if (entries.length === 0) return cleanSummary;
  return {
    isDirty: true,
    labels: entries.flatMap((entry) => entry.labels),
    canSave: entries.every((entry) => entry.onSave !== undefined),
    canDiscard: entries.some((entry) => entry.onDiscard !== undefined),
  };
}

function isSameSummary(a: UnsavedChangesSummary, b: UnsavedChangesSummary): boolean {
  return (
    a.isDirty === b.isDirty &&
    a.canSave === b.canSave &&
    a.canDiscard === b.canDiscard &&
    a.labels.length === b.labels.length &&
    a.labels.every((label, index) => label === b.labels[index])
  );
}

/**
 * Runs `run` on each dirty registration once, in registration order. The registrations are read
 * afresh before each one, so a removed source is skipped, a replaced one runs its current actions,
 * and one that became dirty meanwhile takes its turn.
 */
async function runInTurn(registry: Registry, run: (entry: UnsavedChangesEntry) => CallbackResult) {
  const done = new Set<string>();
  let cursor = registry.entries.entries();
  let version = registry.version;
  for (;;) {
    const next = cursor.next();
    if (next.done) return;
    const [key, entry] = next.value;
    if (!entry.isDirty || done.has(key)) continue;
    done.add(key);
    await run(entry);
    if (version === registry.version) continue;
    // An earlier registration may have become dirty while the action was running.
    cursor = registry.entries.entries();
    version = registry.version;
  }
}

function saveEntry(entry: UnsavedChangesEntry) {
  if (!entry.onSave) throw new Error('A dirty source cannot save.', { cause: unsavable });
  return entry.onSave();
}

/** A store of dirty registrations whose summary a guard subscribes to. */
export function createUnsavedChangesStore(): UnsavedChangesStore {
  const entries = new Map<string, UnsavedChangesEntry>();
  const registry: Registry = { entries, version: 0 };
  const listeners = new Set<() => void>();
  let summary = cleanSummary;
  const dirtyEntries = () => [...entries.values()].filter((entry) => entry.isDirty);
  const refresh = () => {
    const next = summarize(dirtyEntries());
    if (isSameSummary(next, summary)) return;
    summary = next;
    for (const listener of listeners) listener();
  };
  return {
    set(key, entry) {
      entries.set(key, entry);
      registry.version += 1;
      refresh();
    },
    delete(key) {
      entries.delete(key);
      registry.version += 1;
      refresh();
    },
    getSummary: () => summary,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    save: () => runInTurn(registry, saveEntry),
    discard: () => runInTurn(registry, (entry) => entry.onDiscard?.()),
  };
}
