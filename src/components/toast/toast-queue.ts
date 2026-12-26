// The toast queue: a building-block queue for order and visibility, plus content that updates in
// place, lifetimes the toasts restart, promise toasts and exits that play before removal.

import type { ReactNode } from 'react';
import type { Tone } from '../../core/props.js';
import type { IconSource } from '../icon/icon.js';
import { createToastTimer } from './toast-timer.js';

export type ToastTone = Extract<Tone, 'info' | 'success' | 'warning' | 'danger'>;

/** An inline action, drawn as a button: pressing it runs `onPress`, then dismisses the toast. */
export interface ToastAction {
  label: string;
  onPress: () => void;
}

/** What a toast shows. */
export interface ToastContent {
  /** Defaults to `info`. `warning` and `danger` are announced assertively, the others politely. */
  tone?: ToastTone | undefined;
  title: ReactNode;
  description?: ReactNode;
  /** Replaces the tone's glyph: an imported icon component or rendered element. */
  icon?: IconSource;
  action?: ToastAction | undefined;
  /** Work is in progress: a busy indicator replaces the glyph and the toast has no timeout. */
  isPending?: boolean | undefined;
}

export interface ToastAddOptions {
  /** Called once the toast has closed, unless it was replaced or cleared. */
  onClose?: (() => void) | undefined;
  /**
   * Milliseconds before the toast closes itself; `0` keeps it until it is dismissed. Defaults to the
   * queue's `defaultTimeout`, or to `0` for a pending toast. Hovering or focusing the toasts pauses
   * every timer.
   */
  timeout?: number | undefined;
  /** A caller key: adding a toast with the key of one still open replaces it. */
  id?: string | undefined;
}

export interface ToastUpdateOptions {
  /** A new lifetime in milliseconds, counted from the update; `0` keeps the toast until dismissed. */
  timeout?: number | undefined;
}

/** The contents of a promise toast: while it runs, once it resolves, and once it rejects. */
export interface ToastPromiseContents<T> {
  pending: ToastContent;
  /** Defaults to the `success` tone. */
  success: ToastContent | ((value: T) => ToastContent);
  /** Defaults to the `danger` tone. */
  error: ToastContent | ((cause: unknown) => ToastContent);
}

export interface ToastQueueOptions {
  /** How many toasts show at once; the rest wait their turn. Defaults to no limit. */
  maxVisibleToasts?: number | undefined;
  /** Timeout for toasts added without one, in milliseconds. Defaults to 5000; `0` disables it. */
  defaultTimeout?: number | undefined;
}

/**
 * The toasts to show, newest first. The host creates one with `createToastQueue`, renders it in a
 * `ToastRegion` and calls `add` whenever something happened; `close` and `clear` remove toasts early.
 */
export interface ToastQueue {
  /** Adds a toast and returns its key. */
  add: (content: ToastContent, options?: ToastAddOptions) => string;
  /** Changes a queued toast in place, keeping its position and, unless told otherwise, its timer. */
  update: (key: string, content: ToastContent, options?: ToastUpdateOptions) => void;
  /** Adds a pending toast that turns into a success or error toast when `promise` settles. */
  promise: <T>(
    promise: Promise<T>,
    contents: ToastPromiseContents<T>,
    options?: ToastAddOptions,
  ) => string;
  /** Closes one toast, calling its `onClose` once its exit ends. */
  close: (key: string) => void;
  /** Removes every toast at once, without calling their `onClose`. */
  clear: () => void;
  /** The timeout of toasts added without one, in milliseconds. */
  readonly defaultTimeout: number;
}

/**
 * The building block's queue a library queue drives: it orders the toasts and shows the visible ones.
 */
interface ToastStore {
  add: (content: ToastContent, options: { onClose: () => void }) => string;
  close: (key: string) => void;
  clear: () => void;
}

/** What a queued toast shows now, how long it lives and whether it is still open. */
export interface ToastSnapshot {
  content: ToastContent;
  /** Counts lifetime restarts, so the toast restarts its timer even with the same timeout. */
  lifetime: number;
  /** False once the toast is closing and playing its exit. */
  isOpen: boolean;
}

/** How a rendered toast follows its queue entry. */
export interface ToastLifecycle {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => ToastSnapshot;
  /**
   * Counts a copy that is shown or exiting; the release removes a closing toast once no copy is
   * left.
   */
  mount: () => () => void;
  /** Runs the open toast's action once, then closes it. */
  runAction: () => void;
  timer: ToastTimer;
}

type ToastTimer = ReturnType<typeof createToastTimer>;

const defaultToastTimeout = 5000;

/** Lifecycles by the content object the React Aria queue holds for each toast. */
const lifecycles = new WeakMap<object, ToastLifecycle>();

/** The lifecycle of a toast, which every toast gets as `createToastQueue` adds it. */
export function getToastLifecycle(content: ToastContent): ToastLifecycle {
  const lifecycle = lifecycles.get(content);
  if (!lifecycle) throw new Error('A toast must come from createToastQueue.');
  return lifecycle;
}

function resolveContent<T>(content: ToastContent | ((value: T) => ToastContent), value: T) {
  return typeof content === 'function' ? content(value) : content;
}

/** The lifetime an update starts: its own, none while pending, the default once done, else none. */
function resolveUpdateTimeout(
  previous: ToastContent,
  next: ToastContent,
  { options, defaultTimeout }: { options?: ToastUpdateOptions | undefined; defaultTimeout: number },
): number | undefined {
  if (options?.timeout !== undefined) return options.timeout;
  if (next.isPending && !previous.isPending) return 0;
  if (previous.isPending && !next.isPending) return defaultTimeout;
  return undefined;
}

interface ToastRecord {
  snapshot: ToastSnapshot;
  listeners: Set<() => void>;
  mounted: number;
  timer: ToastTimer;
  /** Milliseconds the toast lives once shown; 0 keeps it until it is dismissed. */
  timeout: number;
}

function createRecord(content: ToastContent, timer: ToastTimer, timeout: number): ToastRecord {
  const snapshot = { content, lifetime: 0, isOpen: true };
  return { snapshot, listeners: new Set(), mounted: 0, timer, timeout };
}

/**
 * How many passing toasts a queue holds, shown or waiting. Their timers stop while the page is
 * hidden, so a page in a background tab would otherwise collect them without end.
 */
const maxPassingToasts = 20;

/** Whether an open toast would go by itself and asks nothing of the reader, so it may be dropped. */
function isPassing({ snapshot, timeout }: ToastRecord): boolean {
  const { content, isOpen } = snapshot;
  return isOpen && timeout > 0 && !content.isPending && !content.action;
}

/**
 * Counts the message of `key` as the newest, then drops the passing toasts with the oldest messages
 * beyond the number a queue holds, without an exit, as if they had timed out. `records` is in the
 * order of the messages: the outcome of a long task is new, however long ago its toast was added.
 */
function takeMessage(
  records: Map<string, ToastRecord>,
  key: string,
  removeNow: (key: string) => void,
) {
  const newest = records.get(key);
  records.delete(key);
  if (newest) records.set(key, newest);
  const passing = [...records].filter(([, record]) => isPassing(record));
  for (const [key, record] of passing.slice(0, Math.max(0, passing.length - maxPassingToasts))) {
    record.timer.pause();
    record.snapshot = { ...record.snapshot, isOpen: false };
    removeNow(key);
  }
}

function setSnapshot(record: ToastRecord, snapshot: ToastSnapshot) {
  record.snapshot = snapshot;
  for (const listener of record.listeners) listener();
}

function createLifecycle(
  record: ToastRecord,
  remove: () => void,
  close: () => void,
): ToastLifecycle {
  let hasActed = false;
  return {
    subscribe: (listener) => {
      record.listeners.add(listener);
      return () => record.listeners.delete(listener);
    },
    getSnapshot: () => record.snapshot,
    mount: () => {
      record.mounted += 1;
      return () => {
        record.mounted -= 1;
        // An open toast stays queued for the next renderer. A closing one leaves when its last
        // copy finishes exiting or unmounts.
        if (record.mounted === 0 && !record.snapshot.isOpen) remove();
      };
    },
    runAction: () => {
      const { content, isOpen } = record.snapshot;
      if (!isOpen || hasActed || !content.action) return;
      // A host action may dispatch another press synchronously, before the toast starts its exit.
      hasActed = true;
      try {
        content.action.onPress();
      } finally {
        close();
      }
    },
    timer: record.timer,
  };
}

/** Adds the pending toast of a promise and settles it in place when the promise does. */
function startPromiseToast<T>({
  queue,
  work,
  contents: { pending, success, error: failure },
  options: { timeout, ...options } = {},
}: {
  queue: Pick<ToastQueue, 'add' | 'update' | 'close'>;
  work: Promise<T>;
  contents: ToastPromiseContents<T>;
  options?: ToastAddOptions | undefined;
}): string {
  const key = queue.add({ ...pending, isPending: true }, { ...options, timeout: 0 });
  const settle = (content: ToastContent, tone: ToastTone) =>
    queue.update(
      key,
      { ...content, tone: content.tone ?? tone, isPending: false },
      timeout === undefined ? {} : { timeout },
    );
  const fail = (cause: unknown) => {
    try {
      settle(resolveContent(failure, cause), 'danger');
    } catch (error) {
      // Nothing is left to show, and the spinner must not stay.
      reportCallbackError(error);
      queue.close(key);
    }
  };
  work.then((value) => {
    try {
      settle(resolveContent(success, value), 'success');
    } catch (error) {
      reportCallbackError(error);
      fail(error);
    }
  }, fail);
  return key;
}

/**
 * Reports an error a host callback threw, as an uncaught error would be, without unwinding the
 * queue or the React effect that closed the toast.
 */
function reportCallbackError(cause: unknown) {
  if (typeof globalThis.reportError === 'function') globalThis.reportError(cause);
  else
    setTimeout(() => {
      throw cause;
    });
}

/**
 * Runs and empties `callbacks` in order, including any a callback adds. Each runs once; an error one
 * throws is reported and the others still run.
 */
function runCallbacks(callbacks: Array<() => void>) {
  for (let callback = callbacks.shift(); callback; callback = callbacks.shift()) {
    try {
      callback();
    } catch (error) {
      reportCallbackError(error);
    }
  }
}

/** The building block calls onClose before removal, so wait to call hosts until it has finished. */
function createStoreRemoval(storeClose: ToastStore['close']) {
  const closed: Array<() => void> = [];
  let closing = 0;
  function removeNow(key: string) {
    closing += 1;
    try {
      storeClose(key);
    } finally {
      closing -= 1;
    }
    if (closing === 0) runCallbacks(closed);
  }
  return { removeNow, queueCallback: (callback: () => void) => closed.push(callback) };
}

/**
 * A toast queue over a building-block queue, adding a default timeout, replacement by `id`,
 * in-place updates, promise toasts and closing exits. Every close (its timer, its dismiss button,
 * its action or `close`) first lets a rendered toast play its exit, then removes it.
 */
export function createQueueOverStore(
  ariaQueue: ToastStore,
  { defaultTimeout = defaultToastTimeout }: ToastQueueOptions = {},
): ToastQueue {
  const { removeNow, queueCallback } = createStoreRemoval(ariaQueue.close.bind(ariaQueue));
  const records = new Map<string, ToastRecord>();
  const keysById = new Map<string, string>();
  const replacedKeys = new Set<string>();

  // Timers and the building block's dismiss buttons all close through the queue's `close`.
  ariaQueue.close = (key) => {
    const record = records.get(key);
    if (!record?.snapshot.isOpen) return;
    record.timer.pause();
    const snapshot = { ...record.snapshot, isOpen: false };
    if (record.mounted > 0) {
      setSnapshot(record, snapshot);
      return;
    }
    record.snapshot = snapshot;
    removeNow(key);
  };
  function add(content: ToastContent, { id, onClose, timeout }: ToastAddOptions = {}) {
    const lifetime = timeout ?? (content.isPending ? 0 : defaultTimeout);
    const previous = id === undefined ? undefined : keysById.get(id);
    // Only an open toast is replaced; one already closing keeps its onClose.
    if (previous !== undefined && records.get(previous)?.snapshot.isOpen) {
      replacedKeys.add(previous);
      ariaQueue.close(previous);
    }
    const queued = { ...content };
    const key = ariaQueue.add(queued, {
      onClose: () => {
        records.delete(key);
        if (id !== undefined && keysById.get(id) === key) keysById.delete(id);
        if (!replacedKeys.delete(key) && onClose) queueCallback(onClose);
      },
    });
    const close = () => ariaQueue.close(key);
    const record = createRecord(content, createToastTimer(lifetime, close), lifetime);
    records.set(key, record);
    // A toast is removed once, when its last copy leaves, unless already gone.
    const remove = () => {
      if (records.get(key) === record) removeNow(key);
    };
    lifecycles.set(queued, createLifecycle(record, remove, close));
    if (id !== undefined) keysById.set(id, key);
    takeMessage(records, key, removeNow);
    return key;
  }

  function update(key: string, content: ToastContent, options?: ToastUpdateOptions) {
    const record = records.get(key);
    if (!record?.snapshot.isOpen) return;
    const previous = record.snapshot;
    const timeout = resolveUpdateTimeout(previous.content, content, { options, defaultTimeout });
    if (timeout !== undefined) {
      record.timer.reset(timeout);
      record.timeout = timeout;
    }
    const lifetime = timeout === undefined ? previous.lifetime : previous.lifetime + 1;
    setSnapshot(record, { ...previous, content, lifetime });
    takeMessage(records, key, removeNow);
  }

  function clear() {
    for (const record of records.values()) {
      record.timer.pause();
      record.snapshot = { ...record.snapshot, isOpen: false };
    }
    keysById.clear();
    replacedKeys.clear();
    records.clear();
    ariaQueue.clear();
  }

  const close = (key: string) => ariaQueue.close(key);
  return {
    add,
    update,
    promise: (work, contents, options) =>
      startPromiseToast({ queue: { add, update, close }, work, contents, options }),
    close,
    clear,
    defaultTimeout,
  };
}
