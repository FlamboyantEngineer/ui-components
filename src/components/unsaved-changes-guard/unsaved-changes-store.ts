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
  /** The child guard whose dirty editors this registration represents. */
  nested?: UnsavedChangesStore;
}

interface DiscardPlan {
  run: () => Promise<void>;
  /** Every remaining dirty editor was confirmed and has no discard action left. */
  isCovered: () => boolean;
}

/** Where a guard's registrations stand together. */
export interface UnsavedChangesSummary {
  isDirty: boolean;
  /** The labels of the dirty sources, in registration order. */
  labels: readonly string[];
  /** Every dirty source can save. */
  canSave: boolean;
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
  /** Captures the dirty editors at confirmation, including those under nested guards. */
  prepareDiscard: () => DiscardPlan;
}

/** Identity lasts until this editor becomes clean or leaves the guard. */
interface Registration {
  entry: UnsavedChangesEntry;
}

interface Registry {
  entries: ReadonlyMap<string, Registration>;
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
};

function summarize(entries: Iterable<Registration>): UnsavedChangesSummary {
  const labels: string[] = [];
  let isDirty = false;
  let canSave = true;
  for (const { entry } of entries) {
    if (!entry.isDirty) continue;
    isDirty = true;
    labels.push(...entry.labels);
    if (!entry.onSave) canSave = false;
  }
  return isDirty ? { isDirty, labels, canSave } : cleanSummary;
}

function isSameSummary(a: UnsavedChangesSummary, b: UnsavedChangesSummary): boolean {
  return (
    a.isDirty === b.isDirty &&
    a.canSave === b.canSave &&
    a.labels.length === b.labels.length &&
    a.labels.every((label, index) => label === b.labels[index])
  );
}

/** Save includes editors that became dirty while an earlier save was running. */
async function saveInTurn(registry: Registry) {
  const done = new Set<string>();
  let cursor = registry.entries.entries();
  let version = registry.version;
  for (;;) {
    const next = cursor.next();
    if (next.done) return;
    const [key, { entry }] = next.value;
    if (!entry.isDirty || done.has(key)) continue;
    if (!entry.onSave) throw new Error('A dirty source cannot save.', { cause: unsavable });
    done.add(key);
    await entry.onSave();
    if (version === registry.version) continue;
    cursor = registry.entries.entries();
    version = registry.version;
  }
}

/** Snapshot membership before any action can change it. Read each live callback at its turn. */
function prepareDiscard(entries: Registry['entries']): DiscardPlan {
  const confirmed = new Map<Registration, DiscardPlan | undefined>();
  for (const source of entries.values()) {
    if (source.entry.isDirty) confirmed.set(source, source.entry.nested?.prepareDiscard());
  }
  return {
    async run() {
      for (const source of entries.values()) {
        if (!confirmed.has(source)) continue;
        const nested = confirmed.get(source);
        if (nested) await nested.run();
        else await source.entry.onDiscard?.();
      }
    },
    isCovered() {
      for (const source of entries.values()) {
        if (!source.entry.isDirty) continue;
        if (!confirmed.has(source) || source.entry.onDiscard) return false;
        if (confirmed.get(source)?.isCovered() === false) return false;
      }
      return true;
    },
  };
}

/** A store of dirty registrations whose summary a guard subscribes to. */
export function createUnsavedChangesStore(): UnsavedChangesStore {
  const entries = new Map<string, Registration>();
  const registry: Registry = { entries, version: 0 };
  const listeners = new Set<() => void>();
  let summary = cleanSummary;
  const refresh = () => {
    const next = summarize(entries.values());
    if (isSameSummary(next, summary)) return;
    summary = next;
    for (const listener of listeners) listener();
  };
  return {
    set(key, entry) {
      const previous = entries.get(key);
      const wasDirty = previous?.entry.isDirty;
      if (previous && wasDirty && entry.isDirty && previous.entry.nested === entry.nested) {
        previous.entry = entry;
      } else {
        entries.set(key, { entry });
        if (!wasDirty && !entry.isDirty) return;
      }
      registry.version += 1;
      refresh();
    },
    delete(key) {
      const previous = entries.get(key);
      entries.delete(key);
      if (!previous?.entry.isDirty) return;
      registry.version += 1;
      refresh();
    },
    getSummary: () => summary,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    save: () => saveInTurn(registry),
    prepareDiscard: () => prepareDiscard(entries),
  };
}
