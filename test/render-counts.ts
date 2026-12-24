// Counts React's work for the tests that hold a component to drawing nothing it need not: the
// commits in every React root and the components each commit drew, through a stand-in for the
// React DevTools hook, which React calls after every commit in every build. `test/setup.ts`
// installs it before React loads.

import { expect } from 'vitest';

// The parts of React's fibers the count reads. Tags and the performed-work flag are React's own
// (ReactWorkTags, ReactFiberFlags), the same in every build since React 17.
interface Fiber {
  readonly tag: number;
  /** For the tags the count reads (components, memos, context providers), a component or context. */
  readonly type: Named | null;
  readonly elementType: Named | null;
  readonly flags: number;
  readonly child: Fiber | null;
  readonly sibling: Fiber | null;
  readonly alternate: Fiber | null;
  /** For a context provider, the props holding its value. */
  readonly memoizedProps: { readonly value?: unknown } | null;
}
interface Named {
  readonly displayName?: string;
  readonly name?: string;
  readonly render?: Named;
}
interface DevToolsHook {
  supportsFiber?: boolean;
  renderers?: Map<number, unknown>;
  /** React passes its renderer, which the stand-in only counts. */
  inject?: () => number;
  onCommitFiberRoot?: (id: number, root: { current: Fiber }, ...rest: unknown[]) => void;
  onCommitFiberUnmount?: () => void;
  onPostCommitFiberRoot?: () => void;
  onScheduleFiberRoot?: () => void;
  setStrictMode?: () => void;
}

/** The display name of a context provider's context. */
const contextName = (fiber: Fiber) => fiber.type?.displayName ?? '(context)';

/** What React did while it was counted. */
export interface CommitCounts {
  /** Commits, in every React root of the page, an empty one (nothing drawn) included. */
  readonly commits: number;
  /** Components drawn again, by display name, summed over the commits. */
  readonly drawn: Readonly<Record<string, number>>;
  /** Components drawn for the first time, by display name. */
  readonly mounted: Readonly<Record<string, number>>;
  /** Context providers whose value changed, by the context's display name. */
  readonly contexts: Readonly<Record<string, number>>;
  /** Every component on the page when the count started. */
  readonly present: ReadonlySet<string>;
}

/** The counter `installCommitCounter` puts on the page's global object. */
export interface CommitCounter {
  /** Starts counting from zero. */
  start(): void;
  /** Stops counting and returns what was counted since `start`. */
  stop(): CommitCounts;
}

declare global {
  var commitCounter: CommitCounter | undefined;
  var __REACT_DEVTOOLS_GLOBAL_HOOK__: DevToolsHook | undefined;
}

const add = (record: Record<string, number>, name: string) => {
  record[name] = (record[name] ?? 0) + 1;
};

/**
 * Installs the counter as the React DevTools hook, so it must run before React loads. Where a hook
 * is already installed (React DevTools), it keeps it and only counts beside it.
 */
export function installCommitCounter(): void {
  const FUNCTION = 0;
  const CLASS = 1;
  const CONTEXT_PROVIDER = 10;
  const FORWARD_REF = 11;
  const SIMPLE_MEMO = 15;
  const PERFORMED_WORK = 1;
  const global = globalThis;
  if (global.commitCounter) return;

  // A memo component with its own comparison is two fibers, the memo and the function it wraps:
  // only the function is counted, so each component counts once.
  const nameOf = (fiber: Fiber): string | null => {
    if (![FUNCTION, CLASS, FORWARD_REF, SIMPLE_MEMO].includes(fiber.tag)) return null;
    const outer = fiber.elementType;
    const inner = fiber.type;
    return (
      outer?.displayName ??
      inner?.displayName ??
      inner?.render?.displayName ??
      inner?.render?.name ??
      (inner?.name || '(anonymous)')
    );
  };
  let counting = false;
  let counts = { commits: 0, drawn: {}, mounted: {}, contexts: {}, present: new Set<string>() };
  const roots = new Set<{ current: Fiber }>();
  const collectNames = (fiber: Fiber, names: Set<string>) => {
    const name = nameOf(fiber);
    if (name) names.add(name);
    for (let child = fiber.child; child; child = child.sibling) collectNames(child, names);
  };
  const visitMounted = (fiber: Fiber) => {
    const name = nameOf(fiber);
    if (name) add(counts.mounted, name);
    for (let child = fiber.child; child; child = child.sibling) visitMounted(child);
  };
  // A fiber this commit reached is new in it; a subtree React skipped keeps its children, flags
  // from an earlier commit and all, so the walk descends only where the child pointer changed.
  const visit = (fiber: Fiber) => {
    const before = fiber.alternate;
    if (!before) {
      visitMounted(fiber);
      return;
    }
    const name = nameOf(fiber);
    if (name && fiber.flags & PERFORMED_WORK) add(counts.drawn, name);
    if (
      fiber.tag === CONTEXT_PROVIDER &&
      fiber.memoizedProps?.value !== before.memoizedProps?.value
    ) {
      add(counts.contexts, contextName(fiber));
    }
    if (fiber.child === before.child) return;
    for (let child = fiber.child; child; child = child.sibling) visit(child);
  };
  const countCommit = (root: { current: Fiber }) => {
    if (root.current.child) roots.add(root);
    else roots.delete(root);
    if (!counting) return;
    counts.commits += 1;
    visit(root.current);
  };

  const existing = global.__REACT_DEVTOOLS_GLOBAL_HOOK__;
  if (existing) {
    const original = existing.onCommitFiberRoot;
    existing.onCommitFiberRoot = (id, root, ...rest) => {
      countCommit(root);
      original?.call(existing, id, root, ...rest);
    };
  } else {
    let renderers = 0;
    global.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      renderers: new Map(),
      inject: () => (renderers += 1),
      onCommitFiberRoot: (_id, root) => {
        countCommit(root);
      },
      onCommitFiberUnmount: () => undefined,
      onPostCommitFiberRoot: () => undefined,
      onScheduleFiberRoot: () => undefined,
      setStrictMode: () => undefined,
    };
  }
  global.commitCounter = {
    start() {
      const present = new Set<string>();
      for (const root of roots) collectNames(root.current, present);
      counts = { commits: 0, drawn: {}, mounted: {}, contexts: {}, present };
      counting = true;
    },
    stop() {
      counting = false;
      return counts;
    },
  };
}

// Test files that run in Node have no React to count.
if (typeof window !== 'undefined') installCommitCounter();

/** The components drawn, summed over their names. */
export const totalDrawn = (counts: CommitCounts) =>
  Object.values(counts.drawn).reduce((sum, count) => sum + count, 0);

/**
 * Asserts that no component in `names` was drawn again. Each must have been on the page when the
 * count started or have mounted during it, so a renamed or missing component fails instead of passing.
 */
export function expectNotDrawn(counts: CommitCounts, ...names: string[]): void {
  for (const name of names) {
    if (!counts.present.has(name) && !Object.hasOwn(counts.mounted, name)) {
      throw new Error(`${name} was not on the page, so the count says nothing about it`);
    }
    expect(counts.drawn[name], `${name} drawn again`).toBeUndefined();
  }
}

/**
 * Counts React's commits and the components drawn while `action` runs, until it settles. Wrap
 * React's work in `act` inside `action` (user-event does), so the renders it starts, deferred ones
 * included, finish before the count stops.
 */
export async function countCommits(action: () => Promise<void> | void): Promise<CommitCounts> {
  const counter = globalThis.commitCounter;
  if (!counter) throw new Error('The render counter is not installed: import it before React.');
  counter.start();
  try {
    await action();
  } catch (error) {
    // Stops before the error goes on, so the next count starts clean.
    counter.stop();
    throw error;
  }
  return counter.stop();
}
