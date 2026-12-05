// A rich-text engine with no rendered document: the editor state, its plugin views and the
// dispatch body run as in a rendered view, so a document stays editable by commands and
// collaboration while another view, or none, shows it. It reads no DOM.

import type { EditorState, Plugin, PluginView, Transaction } from 'prosemirror-state';
import type { DirectEditorProps, EditorProps, EditorView } from 'prosemirror-view';
import {
  createDomMembers,
  createHeadlessDom,
  findProp,
  type HeadlessDirection,
  isAtTextblockEnd,
} from './headless-view.js';
import type {
  RichTextEngineCommit,
  RichTextEngineHandle,
  RichTextEngineOptions,
} from './rich-text-engine.js';

interface PendingCommit {
  previous: EditorState;
  /** Committed by a transaction, so `onUpdated` fires for it. */
  byTransaction: boolean;
}

interface Engine {
  readonly options: RichTextEngineOptions;
  readonly view: EditorView;
  state: EditorState;
  props: Readonly<EditorProps>;
  pluginViews: PluginView[];
  /** The dispatch bodies and commits running; notifications wait until none is. */
  depth: number;
  pending: PendingCommit[];
  isDestroyed: boolean;
  settleDestroyed: () => void;
}

const headlessViews = new WeakSet<object>();

/** The key name of the `reactKeys` plugin a rendered view adds, which a headless engine drops. */
const reactKeysKey = '@handlewithcare/react-prosemirror/reactKeys$';

function destroyPluginViews(views: PluginView[]) {
  for (let view = views.pop(); view; view = views.pop()) view.destroy?.();
}

/** A plugin can replace the entire set in a create, update or destroy callback. */
function rebuildPluginViews(engine: Engine) {
  const previous = engine.pluginViews;
  const views: PluginView[] = [];
  engine.pluginViews = views;
  destroyPluginViews(previous);
  for (const plugin of engine.state.plugins) {
    if (engine.pluginViews !== views || engine.isDestroyed) return;
    const view = plugin.spec.view?.(engine.view);
    if (!view) continue;
    if (engine.pluginViews === views && !engine.isDestroyed) views.push(view);
    else view.destroy?.();
  }
}

/** As a rendered view does: a new plugin set rebuilds the plugin views, otherwise they update. */
function updatePluginViews(engine: Engine, previous: EditorState) {
  if (previous.plugins !== engine.state.plugins) return rebuildPluginViews(engine);
  const views = engine.pluginViews;
  for (const view of views) {
    if (engine.pluginViews !== views || engine.isDestroyed) return;
    view.update?.(engine.view, previous);
  }
}

/** Fires each commit's notifications in commit order, once no body or commit is running. */
function flushNotifications(engine: Engine) {
  const { afterCommit, onUpdated } = engine.options;
  // Iteration reaches commits appended by a notification, after the pair already being delivered.
  engine.depth += 1;
  let delivered = 0;
  try {
    for (const { previous, byTransaction } of engine.pending) {
      if (engine.isDestroyed) break;
      delivered += 1;
      afterCommit?.(engine.view);
      if (byTransaction && !engine.isDestroyed) onUpdated?.(engine.view, previous);
    }
  } finally {
    engine.pending.splice(0, delivered);
    engine.depth -= 1;
  }
}

/** Commits a state at once: the plugin views see it before the caller continues. */
function commit(engine: Engine, next: EditorState, byTransaction: boolean) {
  if (engine.isDestroyed) return;
  const previous = engine.state;
  engine.state = next;
  // Queued before the plugin views run, so a commit one of them makes is notified after this one.
  engine.pending.push({ previous, byTransaction });
  engine.depth += 1;
  try {
    updatePluginViews(engine, previous);
  } finally {
    engine.depth -= 1;
  }
  if (!engine.isDestroyed && byTransaction && !next.selection.eq(previous.selection)) {
    engine.options.onSelectionChange?.(next.selection, engine.view);
  }
  if (engine.depth === 0) flushNotifications(engine);
}

function dispatch(engine: Engine, tr: Transaction) {
  if (engine.isDestroyed) return;
  const { onTransaction, dispatchTransaction } = engine.options;
  onTransaction?.(tr, engine.view);
  if (engine.isDestroyed) return;
  const applyState = (next: EditorState) => commit(engine, next, true);
  const commits: RichTextEngineCommit = {
    applyState,
    applyDefault: (override) => applyState(engine.state.apply(override ?? tr)),
  };
  engine.depth += 1;
  try {
    if (dispatchTransaction) dispatchTransaction(tr, engine.view, commits);
    else commits.applyDefault();
  } finally {
    engine.depth -= 1;
    if (engine.depth === 0) flushNotifications(engine);
  }
}

function destroy(engine: Engine) {
  if (engine.isDestroyed) return;
  engine.isDestroyed = true;
  destroyPluginViews(engine.pluginViews);
  engine.pending = [];
  engine.options.onUnmounted?.();
  engine.settleDestroyed();
}

/** The view members of an engine, in the shape plugins and commands take a rendered view in. */
function createView(engine: () => Engine): EditorView {
  const view = {
    ...createDomMembers(),
    dom: createHeadlessDom(),
    editable: false,
    composing: false,
    dragging: null,
    get state() {
      return engine().state;
    },
    get props() {
      return { ...engine().props, state: engine().state };
    },
    get isDestroyed() {
      return engine().isDestroyed;
    },
    /** No document holds a headless view. */
    root: null,
    dispatch: (tr: Transaction) => dispatch(engine(), tr),
    hasFocus: () => false,
    focus: () => undefined,
    endOfTextblock: (direction: HeadlessDirection, state?: EditorState) =>
      isAtTextblockEnd(state ?? engine().state, direction),
    someProp: (name: string, select?: (value: never) => unknown) =>
      findProp({ props: engine().props, plugins: engine().state.plugins }, name, select),
    updateState: (state: EditorState) => commit(engine(), state, false),
    setProps: ({ state, ...props }: Partial<DirectEditorProps>) => {
      engine().props = { ...engine().props, ...props };
      commit(engine(), state ?? engine().state, false);
    },
    update: ({ state, ...props }: DirectEditorProps) => {
      engine().props = props;
      commit(engine(), state, false);
    },
    destroy: () => destroy(engine()),
  };
  headlessViews.add(view);
  // oxlint-disable-next-line quality/no-chained-type-assertions -- the headless view implements every member the engine reads, and throws for the rest
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the headless view implements every member the engine reads, and throws for the rest
  return view as unknown as EditorView;
}

/** Whether a plugin is the `reactKeys` plugin of a rendered view. */
export function isReactKeysPlugin(plugin: Plugin): boolean {
  // oxlint-disable-next-line quality/no-chained-type-assertions -- plugins carry a string key at runtime, which the engine's types keep private
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- plugins carry a string key at runtime, which the engine's types keep private
  return (plugin as unknown as { key: string }).key.startsWith(reactKeysKey);
}

/**
 * The state without the `reactKeys` plugin a rendered view adds, for a headless engine; every
 * other plugin keeps its instance and state. Returns the state itself when it holds none.
 */
export function withoutReactKeys(state: EditorState): EditorState {
  const plugins = state.plugins.filter((plugin) => !isReactKeysPlugin(plugin));
  return plugins.length === state.plugins.length ? state : state.reconfigure({ plugins });
}

/** Whether a view is a headless engine's, which renders no document. */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- any thrown value may be asked about; only the marked ones match.
export function isRichTextHeadlessView(view: unknown): boolean {
  return typeof view === 'object' && view !== null && headlessViews.has(view);
}

/**
 * Runs an engine with no rendered document. Plugin views are created at once, `afterCommit` and
 * `onMounted` fire before this returns, then the notifications of any commit a plugin view made
 * while it was created. Commits land at once, and their notifications fire once the outermost
 * dispatch body returns. Members that need a rendered document, such as `coordsAtPos`, throw.
 */
export function createRichTextHeadlessEngine(options: RichTextEngineOptions): RichTextEngineHandle {
  let settleDestroyed!: () => void;
  const destroyed = new Promise<void>((resolve) => {
    settleDestroyed = resolve;
  });
  const engine: Engine = {
    options,
    view: createView(() => engine),
    state: options.state,
    props: options.props ?? {},
    pluginViews: [],
    // Held while the plugin views are created, so a commit one makes waits for `onMounted`.
    depth: 1,
    pending: [],
    isDestroyed: false,
    settleDestroyed: () => settleDestroyed(),
  };
  try {
    rebuildPluginViews(engine);
  } catch (error) {
    destroyPluginViews(engine.pluginViews);
    throw error;
  }
  if (!engine.isDestroyed) options.afterCommit?.(engine.view);
  if (!engine.isDestroyed) options.onMounted?.(engine.view);
  engine.depth = 0;
  flushNotifications(engine);
  return {
    view: engine.view,
    getView: () => (engine.isDestroyed ? null : engine.view),
    replaceState: (next) => {
      if (engine.isDestroyed) return Promise.reject(new Error('The engine is destroyed.'));
      try {
        commit(engine, next, false);
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
      return Promise.resolve();
    },
    destroy: () => destroy(engine),
    whenDestroyed: () => destroyed,
  };
}
