'use client';

// Sending a composer's draft: at once, or once the host accepts it (specs/MESSAGE-COMPOSER.md,
// UIC-MESSAGE-COMPOSER-3.9; specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-1.3).

import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import type { CallbackResult } from '../core/props.js';
import { type PersistentStateCodec, useStorage } from '../core/provider.js';
import { createSafeStorage, type UiStorage } from '../core/storage.js';
import { isThenable } from './is-thenable.js';
import { useStoredDraftSubmission } from './stored-draft-submission.js';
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
  /** Comment editors coordinate acceptance across persisted copies of the same draft. */
  storedDraft?: { flush: () => void; clear: () => void };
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
  controlled: boolean;
  key: string | undefined;
  storage: UiStorage | undefined;
}

function draftOwner<T>(
  { persistKey, isControlled, visit }: SubmissionOptions<T>,
  adapter: UiStorage,
): DraftOwner {
  return {
    visit,
    key: persistKey,
    controlled: isControlled,
    storage: persistKey === undefined || isControlled ? undefined : createSafeStorage(adapter),
  };
}

interface PendingSubmission extends AcceptedDraft {
  wasEdited: boolean;
}

const isSameOwner = (a: DraftOwner, b: DraftOwner) =>
  a.visit === b.visit &&
  a.key === b.key &&
  a.storage === b.storage &&
  a.controlled === b.controlled;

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
  // A synchronous submit can queue a new controlled value or owner in the same event.
  // Inspect the committed field before asking its controller to clear it.
  const [, requestCheck] = useState(0);
  const connected = useRef(false);
  const retained = useRef<AcceptedDraft | null>(null);
  useLayoutEffect(() => {
    connected.current = true;
    const accepted = retained.current;
    retained.current = null;
    if (accepted && isSameOwner(owner.current, accepted.owner)) {
      const { storage, key } = accepted.owner;
      // Comment editors already checked storage at settlement. Reconcile only the field here.
      const stored =
        key === undefined || options.current.storedDraft ? null : storage?.getItem(key);
      if (stored === null || stored === undefined || stored === accepted.sent)
        clearMatchingDraft(options.current, accepted);
    }
    return () => {
      connected.current = false;
    };
  });

  return (accepted: PendingSubmission) => {
    const { owner: from, wasEdited } = accepted;
    if (wasEdited) return;
    if (options.current.storedDraft) {
      if (!isSameOwner(owner.current, from)) return;
      retained.current = accepted;
      requestCheck((version) => version + 1);
      return;
    }
    if (isSameOwner(owner.current, from)) {
      if (connected.current) return clearMatchingDraft(options.current, accepted);
      retained.current = accepted;
    }
    if (from.key !== undefined && from.storage?.getItem(from.key) === accepted.sent) {
      from.storage.removeItem(from.key);
    }
  };
}

function clearMatchingDraft<T>(options: SubmissionOptions<T>, { sent, session }: AcceptedDraft) {
  const { draft, empty, codec, setDraft, storedDraft, isControlled, persistKey, draftSession } =
    options;
  if (draftSession?.id !== session || codec.stringify(draft) !== sent) return;
  draftSession?.onAccepted();
  if (storedDraft && !isControlled && persistKey !== undefined) storedDraft.clear();
  else setDraft(empty);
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
  const latest = useLatest(options);
  const owner = draftOwner(options, useStorage());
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

  const shared = useStoredDraftSubmission(
    options.storedDraft ? owner.storage : undefined,
    owner.key,
    (sent) => clear({ owner, wasEdited: false, sent, session: options.draftSession?.id }),
  );
  const prepare = (value: T) => {
    const encoded = options.storedDraft ? options.codec.stringify(value) : undefined;
    const finish = encoded === undefined ? undefined : shared.begin?.(encoded);
    if (finish) options.storedDraft?.flush();
    return { encoded, finish };
  };
  const send = (value: T, clearsDraft: boolean, submitter = options.onSubmit) => {
    if (!submitter || inFlight.current.some((entry) => isSameOwner(entry.owner, owner))) return;
    const { encoded, finish } = prepare(value);
    if (shared.begin && !finish) return;
    const session = options.draftSession?.id;
    let result: CallbackResult;
    try {
      result = submitter(value);
    } catch (error) {
      finish?.(false);
      fail(error);
      return;
    }
    // Only an asynchronous acceptance needs the sent text, to clear a draft not edited since.
    const submission: PendingSubmission = { owner, wasEdited: false, sent: encoded ?? '', session };
    const accept = (isImmediate: boolean) => {
      if (finish) return finish(true);
      if (!clearsDraft) return;
      if (isImmediate && encoded === undefined) {
        options.draftSession?.onAccepted();
        options.setDraft(options.empty);
      } else clear(submission);
    };
    if (!isThenable(result)) return accept(true);
    submission.sent = encoded ?? options.codec.stringify(value);
    if (!finish) track(submission, true);
    void Promise.resolve(result).then(
      () => {
        if (!finish) track(submission, false);
        accept(false);
      },
      // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value.
      (error: unknown) => {
        if (finish) finish(false);
        else track(submission, false);
        fail(error);
      },
    );
  };
  const setDraft = (next: T) => {
    shared.edit();
    const pending = inFlight.current.find((entry) => isSameOwner(entry.owner, owner));
    if (pending) pending.wasEdited = true;
    options.setDraft(next);
  };
  return {
    isSubmitting: shared.pending || waiting.some((entry) => isSameOwner(entry, owner)),
    send,
    setDraft,
  };
}
