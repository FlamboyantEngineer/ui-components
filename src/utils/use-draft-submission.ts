'use client';

// Sending a composer's draft: at once, or once the host accepts it (specs/MESSAGE-COMPOSER.md,
// UIC-MESSAGE-COMPOSER-3.9; specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-1.3).

import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import type { CallbackResult } from '../core/props.js';
import { type PersistentStateCodec, useStorage } from '../core/provider.js';
import { createSafeStorage, type UiStorage } from '../core/storage.js';
import { isThenable } from './is-thenable.js';
import { useLatest } from './use-latest.js';

/** Hands a value to the host, which may accept it later through a promise. */
export type Submitter<T> = (value: T) => CallbackResult;

/** A quote and its draft share a revision. Accept both together while the session is current. */
export interface DraftSession {
  id: number;
  onAccepted: () => void;
}

interface SubmissionOptions<T> {
  visit?: object | undefined;
  draftSession?: DraftSession | undefined;
  onSubmit?: Submitter<T> | undefined;
  onSubmitError?: ((cause: unknown) => void) | undefined;
  persistKey?: string | undefined;
  /** The draft once it is sent. */
  empty: T;
  /** How the draft is stored under `persistKey`, which also tells whether two drafts are the same. */
  codec: PersistentStateCodec<T>;
  /** The host holds the draft, so the provider's storage does not. */
  isControlled: boolean;
  draft: T;
  setDraft: (next: T) => void;
}

interface Submission<T> {
  /** A message sent from this draft waits for the host to accept it. */
  isSubmitting: boolean;
  /**
   * Sends the value through `submitter` (`onSubmit` by default); with `clearsDraft`, empties the
   * draft once the host has accepted it.
   */
  send: (value: T, clearsDraft: boolean, submitter?: Submitter<T>) => void;
  /**
   * Changes the draft as the reader does. A message sent before empties the draft only while no
   * such change came since, even one that typed the same words again.
   */
  setDraft: (next: T) => void;
}

/**
 * Whose draft a message was sent from: the key, and the storage adapter that holds the draft under
 * it. A draft without a key, or one the host controls, belongs to no adapter.
 */
interface DraftOwner {
  visit: object | undefined;
  key: string | undefined;
  storage: UiStorage | undefined;
}

interface PendingSubmission extends AcceptedDraft {
  wasEdited: boolean;
}

const isSameOwner = (a: DraftOwner, b: DraftOwner) =>
  a.visit === b.visit && a.key === b.key && a.storage === b.storage;

interface AcceptedDraft {
  owner: DraftOwner;
  sent: string;
  session: number | undefined;
}

/**
 * Activity disconnects effects while preserving the draft. A completion while disconnected can
 * remove the matching stored text immediately, but must wait for a live composer to clear the
 * field or notify its controller. A true unmount never reconnects.
 */
function useClearAccepted<T>(
  options: RefObject<SubmissionOptions<T>>,
  owner: RefObject<DraftOwner>,
) {
  const connected = useRef(false);
  const retained = useRef<AcceptedDraft | null>(null);
  useLayoutEffect(() => {
    connected.current = true;
    const accepted = retained.current;
    retained.current = null;
    if (accepted && isSameOwner(owner.current, accepted.owner)) {
      const { storage, key } = accepted.owner;
      // A different editor may have saved a new copy while this one was hidden.
      const stored = key === undefined ? null : storage?.getItem(key);
      if (stored === null || stored === undefined || stored === accepted.sent)
        clearMatchingDraft(options.current, accepted);
    }
    return () => {
      connected.current = false;
    };
  }, [options, owner]);

  return (accepted: PendingSubmission) => {
    const { owner: from, wasEdited } = accepted;
    if (wasEdited) return;
    if (isSameOwner(owner.current, from)) {
      if (connected.current) return clearMatchingDraft(options.current, accepted);
      retained.current = accepted;
    }
    if (from.key !== undefined && from.storage?.getItem(from.key) === accepted.sent) {
      from.storage.removeItem(from.key);
    }
  };
}

function clearMatchingDraft<T>(
  { draft, empty, codec, setDraft, draftSession }: SubmissionOptions<T>,
  { sent, session }: AcceptedDraft,
) {
  if (draftSession?.id !== session || codec.stringify(draft) !== sent) return;
  draftSession?.onAccepted();
  setDraft(empty);
}

/**
 * Sends through `onSubmit`, or the submitter a send names. A promise it returns holds sending from the same draft until it
 * settles: once it resolves the draft empties, unless the reader has changed it since through the
 * returned `setDraft` (even back to the same words) or it no longer holds the words sent, and where
 * the draft is another owner's now (the key or the storage adapter changed, or the composer
 * unmounted) only the stored draft it was sent from empties. A throw or a rejection keeps the draft
 * and goes to `onSubmitError`, or is rethrown without it.
 */
export function useDraftSubmission<T>(options: SubmissionOptions<T>): Submission<T> {
  const adapter = useStorage();
  const latest = useLatest(options);
  const owner: DraftOwner = {
    key: options.persistKey,
    visit: options.visit,
    storage:
      options.persistKey === undefined || options.isControlled
        ? undefined
        : createSafeStorage(adapter),
  };
  const latestOwner = useLatest(owner);
  const [waiting, setWaiting] = useState<readonly DraftOwner[]>([]);
  const inFlight = useRef<PendingSubmission[]>([]);
  const clear = useClearAccepted(latest, latestOwner);

  const fail = (cause: unknown) => {
    // A later draft may belong to a different conversation with its own error handler.
    const { onSubmitError } = isSameOwner(latestOwner.current, owner) ? latest.current : options;
    if (!onSubmitError) throw cause;
    onSubmitError(cause);
  };
  const track = (submission: PendingSubmission, isWaiting: boolean) => {
    inFlight.current = isWaiting
      ? [...inFlight.current, submission]
      : inFlight.current.filter((entry) => entry !== submission);
    setWaiting(inFlight.current.map((entry) => entry.owner));
  };

  const send = (value: T, clearsDraft: boolean, submitter = options.onSubmit) => {
    if (!submitter || inFlight.current.some((entry) => isSameOwner(entry.owner, owner))) return;
    let result: CallbackResult;
    try {
      result = submitter(value);
    } catch (error) {
      fail(error);
      return;
    }
    if (!isThenable(result)) {
      if (clearsDraft) {
        options.draftSession?.onAccepted();
        options.setDraft(options.empty);
      }
      return;
    }
    const submission = {
      owner,
      wasEdited: false,
      sent: options.codec.stringify(value),
      session: options.draftSession?.id,
    };
    track(submission, true);
    void Promise.resolve(result).then(
      () => {
        track(submission, false);
        if (clearsDraft) clear(submission);
      },
      // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
      (error: unknown) => {
        track(submission, false);
        fail(error);
      },
    );
  };
  const setDraft = (next: T) => {
    const pending = inFlight.current.find((entry) => isSameOwner(entry.owner, owner));
    if (pending) pending.wasEdited = true;
    options.setDraft(next);
  };
  return { isSubmitting: waiting.some((entry) => isSameOwner(entry, owner)), send, setDraft };
}
