'use client';

import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useInsertionEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useIsClient } from '../utils/use-is-client.js';
import { useDelayedWrite } from './delayed-write.js';
import type { PersistentState, PersistentStateOptions } from './provider.js';
import { useSharedValue } from './shared-value.js';
import {
  parseStoredText,
  readPersistentValue,
  readStoredItem,
  type StorageOwner,
  type UiStorage,
} from './storage.js';

interface StoredStateOptions<T> extends PersistentStateOptions<T> {
  adapter: UiStorage;
  /** Follows the changes other mounted states make under the same key, and tells them of its own. */
  isShared?: boolean | undefined;
}

/** The provider's persisted state, plus a local replacement for storage changes already applied. */
export function useStoredState<T>(
  key: string | undefined,
  initialValue: T | (() => T),
  options: StoredStateOptions<T>,
): [...PersistentState<T>, (value: T) => void] {
  const { codec, writeDelay = 0, isEmpty, adapter, isShared = false } = options;
  // Neither the server render nor hydration reads the store, so both show the fallback; the render
  // after hydration reads it as an adapter change would.
  const isClient = useIsClient();
  const storage = key === undefined || !isClient ? undefined : adapter;
  // Plain state does not belong to an adapter; persisted state belongs to both adapter and key. The
  // stored text read comes along, so a later read can tell whether the store changed since.
  const read = () => readPersistentValue({ storage, key }, initialValue, codec);
  const [state, setState] = useState(() => ({ owner: { key, storage }, ...read() }));
  let current = state;
  if (state.owner.key !== key || state.owner.storage !== storage) {
    current = { owner: { key, storage }, ...read() };
    setState(current);
  }

  const { owner } = current;
  const snapshot = { ...current, codec, writeDelay, isEmpty, read };
  const latestRef = useRef<typeof snapshot | null>(null);
  // Publish the committed owner before a child's layout effect can use its new setter.
  // A suspended render leaves the previous owner active, even across a change of key.
  useInsertionEffect(() => {
    latestRef.current = snapshot;
    return () => {
      latestRef.current = null;
    };
  });
  const delayed = useDelayedWrite(owner);
  // The last owner's pending change lands in its layout cleanup, after the new owner was read in
  // render. A new adapter over the same backing store then holds newer text than that read, so the
  // new owner reads again before paint and keeps what was written. An `Activity` shown again runs
  // the effect for an owner whose state may have moved on from the store, which refused a write or
  // holds nothing for a cleared value: it reads again only when the store changed while hidden.
  const hiddenRef = useRef<{ owner: StorageOwner; raw: string | null } | null>(null);
  useLayoutEffect(() => {
    const latest = latestRef.current;
    const hidden = hiddenRef.current;
    const known = hidden?.owner === owner ? hidden.raw : latest?.raw;
    if (latest && readStoredItem(owner) !== known) setState({ owner, ...latest.read() });
    return () => {
      hiddenRef.current = { owner, raw: readStoredItem(owner) };
    };
  }, [owner]);
  const tellOthers = useSharedValue(owner, isShared, (raw) => {
    const latest = latestRef.current;
    if (latest?.owner !== owner) return;
    const next = parseStoredText(raw, initialValue, codec);
    latest.value = next.value;
    setState({ owner, ...next });
  });

  const setValue = useCallback<Dispatch<SetStateAction<T>>>(
    (action) => {
      const latest = latestRef.current;
      if (latest?.owner !== owner) return;
      const { key, storage } = owner;
      const { codec, value, writeDelay, isEmpty } = latest;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a function action is the updater for T
      const next = typeof action === 'function' ? (action as (previous: T) => T)(value) : action;
      latest.value = next;
      if (key !== undefined && storage !== undefined) {
        const encode = () => (isEmpty?.(next) ? null : codec.stringify(next));
        delayed.schedule({ storage, key, encode }, writeDelay);
        if (isShared) tellOthers(encode);
      }
      setState({ owner, value: next, raw: latest.raw });
    },
    [delayed, owner, isShared, tellOthers],
  );

  // Submission already reconciled the adapter. Updating this copy must never enqueue a
  // second removal that could erase a different editor's next draft.
  const replaceLocal = (value: T) => {
    const latest = latestRef.current;
    if (latest?.owner !== owner) return;
    delayed.cancel();
    latest.value = value;
    setState({ owner, value, raw: readStoredItem(owner) });
  };
  return [current.value, setValue, delayed.flush, replaceLocal];
}
