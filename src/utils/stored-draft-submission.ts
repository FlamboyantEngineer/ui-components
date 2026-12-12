'use client';

import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { UiStorage } from '../core/storage.js';
import { useLatest } from './use-latest.js';

interface Request {
  sent: string;
  edited: boolean;
  accepted: boolean;
}

type Listener = (accepted?: Request) => void;

interface Slot {
  pending?: Request | undefined;
  listeners: Set<Listener>;
}

// A pending send can outlive the component that submitted it. Drop the slot once neither
// a send nor an editor remains. Controlled drafts never enter this registry.
const drafts = new WeakMap<UiStorage, Map<string, Slot>>();

function storedDraft(storage: UiStorage, key: string) {
  const find = () => drafts.get(storage)?.get(key);
  const get = () => {
    const known = find();
    if (known) return known;
    const entries = drafts.get(storage) ?? new Map<string, Slot>();
    drafts.set(storage, entries);
    const slot: Slot = { listeners: new Set() };
    entries.set(key, slot);
    return slot;
  };
  const release = (slot: Slot) => {
    if (!slot.pending && slot.listeners.size === 0) drafts.get(storage)?.delete(key);
  };
  return {
    pending: () => find()?.pending,
    subscribe: (listener: Listener) => {
      const slot = get();
      slot.listeners.add(listener);
      return () => {
        slot.listeners.delete(listener);
        release(slot);
      };
    },
    edit: () => {
      const request = find()?.pending;
      if (request) request.edited = true;
      return request;
    },
    begin: (sent: string) => {
      const slot = get();
      if (slot.pending) return undefined;
      const request: Request = { sent, edited: false, accepted: false };
      slot.pending = request;
      for (const notify of slot.listeners) notify();
      return (accepted: boolean) => {
        slot.pending = undefined;
        request.accepted = accepted;
        if (accepted && !request.edited && storage.getItem(key) === sent) storage.removeItem(key);
        release(slot);
        for (const notify of slot.listeners) notify(accepted ? request : undefined);
      };
    },
    read: () => storage.getItem(key),
  };
}

const noPending = () => undefined;
const noSubscription = () => () => {};

/** One lock per adapter and key. A new editor can join it even after the sender unmounts. */
export function useStoredDraftSubmission(
  storage: UiStorage | undefined,
  key: string | undefined,
  clear: (sent: string) => void,
) {
  const draft = useMemo(
    () => (storage && key !== undefined ? storedDraft(storage, key) : null),
    [storage, key],
  );
  const latest = useLatest(clear);
  const paused = useRef<{ draft: typeof draft; request: Request | undefined } | undefined>(
    undefined,
  );
  const changed = useRef<Request | undefined>(undefined);
  const pending = useSyncExternalStore(
    draft?.subscribe ?? noSubscription,
    draft?.pending ?? noPending,
    noPending,
  );
  useLayoutEffect(() => {
    if (!draft) return undefined;
    // A copy opened after an edit may hold the same words typed again. Other copies
    // that predate the edit should still clear, even before the edit reaches storage.
    const joining = draft.pending();
    if (joining?.edited) changed.current = joining;
    const reconcile = (request?: Request) => {
      if (request && request !== changed.current) latest.current(request.sent);
    };
    // Activity retains the field while its effects are disconnected.
    const previous = paused.current;
    paused.current = undefined;
    if (previous?.draft === draft && previous.request?.accepted && draft.read() === null)
      reconcile(previous.request);
    const unsubscribe = draft.subscribe(reconcile);
    return () => {
      paused.current = { draft, request: draft.pending() };
      unsubscribe();
    };
  }, [draft, latest]);
  return {
    pending: !!pending,
    begin: draft?.begin,
    edit() {
      changed.current = draft?.edit();
    },
  };
}
