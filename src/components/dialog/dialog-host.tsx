'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { useLatest } from '../../utils/use-latest.js';
import { warnInDevelopment } from '../../utils/warn-in-development.js';
import { Dialog } from './dialog.js';
import type {
  DialogContentOptions,
  DialogController,
  DialogEntry,
  DialogHandle,
  DialogOpenOptions,
  DialogRenderOptions,
} from './dialog-controller.js';
import { DialogHostEntryContext, type DialogHostEntryState } from './dialog-host-entry-state.js';

export interface DialogHostProps {
  /** The controller whose open modals the host renders. */
  controller: DialogController;
}

interface DialogHostEntryProps {
  entry: DialogEntry;
  /** False while a closed modal runs its exit, before it leaves the host. */
  isOpen: boolean;
  /** Called once a closed modal's exit has ended. */
  onExitComplete: (() => void) | undefined;
}

/** An open modal has no exit to report yet. */
function ignoreExit() {}

/**
 * How long a closed `render` entry may stay on the page before the host removes it: longer than any
 * exit animation, short enough that a modal that never reports its exit does not linger.
 */
export const DIALOG_ENTRY_EXIT_LIMIT_MS = 1000;

/**
 * Removes a closed `render` entry whose modal has not reported its exit in time, such as a modal
 * of the host's own that ignores `onExitComplete`, and warns the developer.
 */
function useExitLimit(isOpen: boolean, onExitComplete: (() => void) | undefined) {
  const latest = useLatest(onExitComplete);
  useEffect(() => {
    if (isOpen) return undefined;
    const timer = setTimeout(() => {
      warnInDevelopment(
        `A DialogHost entry drawn by \`render\` closed but did not call \`onExitComplete\` within ${DIALOG_ENTRY_EXIT_LIMIT_MS} ms, so the host removed it. Pass the render's \`isOpen\` and \`onExitComplete\` to its modal, or draw it with \`Dialog\`, which takes them from the host.`,
      );
      latest.current?.();
    }, DIALOG_ENTRY_EXIT_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [isOpen, latest]);
}

/** A modal drawn by the entry's `render`, given the host's open state through context too. */
function RenderedEntry({
  render,
  state,
  handle,
}: {
  render: DialogRenderOptions<unknown>['render'];
  state: DialogHostEntryState;
  handle: DialogHandle<unknown>;
}) {
  useExitLimit(state.isOpen, state.onExitComplete);
  return (
    <DialogHostEntryContext value={state}>
      {render({ ...state, close: (result) => handle.close(result), handle })}
    </DialogHostEntryContext>
  );
}

function DialogHostEntry({ entry, isOpen, onExitComplete }: DialogHostEntryProps) {
  const handle = entry.handle as DialogHandle<unknown>;
  const onOpenChange = useCallback(
    (open: boolean) => {
      if (!open) handle.close();
    },
    [handle],
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- entries hold the options `open` received, typed for their own result
  const options = entry.options as DialogOpenOptions<unknown>;
  const exit = onExitComplete ?? ignoreExit;
  const state = useMemo(
    () => ({ isOpen, onOpenChange, onExitComplete: exit }),
    [isOpen, onOpenChange, exit],
  );
  if ('render' in options) {
    return <RenderedEntry render={options.render} state={state} handle={handle} />;
  }
  const { content, ...modalProps } = options;
  return (
    <Dialog
      {...modalProps}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onExitComplete={isOpen ? undefined : onExitComplete}
    >
      {typeof content === 'function' ? content(handle) : content}
    </Dialog>
  );
}

/** A key per controller, so a host given another controller starts its modals afresh. */
const controllerKeys = new WeakMap<DialogController, number>();
let lastControllerKey = 0;

function keyOf(controller: DialogController): number {
  let key = controllerKeys.get(controller);
  if (key === undefined) {
    lastControllerKey += 1;
    key = lastControllerKey;
    controllerKeys.set(controller, key);
  }
  return key;
}

/** Where a modal stands in its controller's opening order; IDs count up as modals open. */
function openingOrder(entry: DialogEntry): number {
  return Number(entry.id.slice(entry.id.lastIndexOf('-') + 1));
}

/**
 * The modals that closed while shown and still run their exit, kept until it ends: a `Dialog` the
 * host draws reports it itself, a modal drawn by `render` calls the `onExitComplete` it was given.
 */
function useLeavingDialogs(shown: readonly DialogEntry[]) {
  const [last, setLast] = useState(shown);
  const [leaving, setLeaving] = useState<readonly DialogEntry[]>([]);
  const isSame =
    last.length === shown.length && last.every((entry, index) => entry === shown[index]);
  if (!isSame) {
    // Adjusting state while rendering keeps a closed modal on the page in the same commit.
    const ids = new Set(shown.map((entry) => entry.id));
    const gone = last.filter((entry) => !ids.has(entry.id));
    setLast(shown);
    if (gone.length > 0) setLeaving((current) => [...current, ...gone]);
  }
  const finish = useCallback((entry: DialogEntry) => {
    setLeaving((current) => current.filter((item) => item !== entry));
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every dialog's options include the content options
    (entry.options as DialogContentOptions).onExitComplete?.();
  }, []);
  return { leaving, finish };
}

/**
 * A controller's open modals, oldest first, kept current as they open, change and close. It reads
 * the same list on a server render, so a host can list the modals anywhere it renders.
 */
export function useDialogs(controller: DialogController): readonly DialogEntry[] {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}

/** One controller's open modals, the most recently opened on top. */
function ControllerDialogs({ controller }: DialogHostProps) {
  const entries = useDialogs(controller);
  // A modal hides everything outside itself when it mounts, so modals mounted in the same commit
  // would hide each other. Newly listed modals mount one commit at a time, oldest first: the host
  // shows the modals it already mounted and at most one more. It tracks them by id, since closing
  // modals and opening as many others in one tick leaves the count unchanged.
  const [mountedIds, setMountedIds] = useState<ReadonlySet<string>>(() => new Set());
  const next = entries.find((entry) => !mountedIds.has(entry.id));
  const shown = entries.filter((entry) => entry === next || mountedIds.has(entry.id));
  const shownKey = shown.map((entry) => entry.id).join(' ');
  useLayoutEffect(() => {
    const ids = shownKey === '' ? [] : shownKey.split(' ');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Each modal must be committed, and hide the rest, before the next one mounts.
    setMountedIds((current) =>
      ids.length === current.size && ids.every((id) => current.has(id)) ? current : new Set(ids),
    );
  }, [shownKey]);
  const { leaving, finish } = useLeavingDialogs(shown);
  const listed = [
    ...shown.map((entry) => ({ entry, isOpen: true })),
    ...leaving.map((entry) => ({ entry, isOpen: false })),
  ].sort((a, b) => openingOrder(a.entry) - openingOrder(b.entry));
  return (
    <>
      {listed.map(({ entry, isOpen }) => (
        <DialogHostEntry
          key={entry.id}
          entry={entry}
          isOpen={isOpen}
          onExitComplete={() => finish(entry)}
        />
      ))}
    </>
  );
}

/**
 * Renders a controller's open modals, the most recently opened on top. Render it once. Given another
 * controller, it drops the modals it showed and shows the new controller's from scratch: modal IDs
 * are unique within one controller only, so no draft, pending state or focus carries across.
 */
export function DialogHost({ controller }: DialogHostProps) {
  return <ControllerDialogs key={keyOf(controller)} controller={controller} />;
}
