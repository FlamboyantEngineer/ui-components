'use client';

import { type DragEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isThenable } from '../../utils/is-thenable.js';
import { useLatest } from '../../utils/use-latest.js';
import {
  canAcceptDrag,
  type FilePartition,
  type FileRejection,
  type FileRules,
  partitionFiles,
} from './file-rules.js';
import type { FileUploadProps } from './file-upload.js';
import { readDraggedItems } from './file-upload-drop.js';

interface ListedFiles {
  held: number;
  identity: object;
}

type IntakeOffer = { files: readonly File[] } | { error: unknown };

/** Keeps the offered files counted in event handlers and in the rendered capacity. */
function useIntakeCount({ held, identity }: ListedFiles) {
  const [count, setCount] = useState(() => ({ held, identity, accepted: 0 }));
  const countRef = useRef(count);
  const isCurrent = count.held === held && count.identity === identity;
  if (!isCurrent) setCount({ held, identity, accepted: 0 });
  useLayoutEffect(() => {
    // A Suspense fallback runs this again for the same list, whose accepted files still count.
    if (countRef.current.held === held && countRef.current.identity === identity) return;
    countRef.current = { held, identity, accepted: 0 };
  }, [held, identity]);
  const reserve = (accepted: number) => {
    if (accepted === 0) return;
    const current = countRef.current;
    const next = { ...current, accepted: current.accepted + accepted };
    countRef.current = next;
    setCount(next);
  };
  return {
    count: held + (isCurrent ? count.accepted : 0),
    readHeld: () => countRef.current.held + countRef.current.accepted,
    reserve,
  };
}

/** Handles a read failure as soon as it occurs, even while the offer waits behind another one. */
function readOffer(offered: readonly File[] | Promise<File[]>): IntakeOffer | Promise<IntakeOffer> {
  return isThenable(offered)
    ? Promise.resolve(offered).then(
        (files) => ({ files }),
        // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
        (error: unknown) => ({ error }),
      )
    : { files: offered };
}

/** Owns queued offers and drops them when the upload is locked or removed. */
function useIntakeLifetime(isLocked: boolean) {
  const queueRef = useRef<Promise<void> | null>(null);
  const lifetimeRef = useRef({});
  useLayoutEffect(() => {
    if (!isLocked) return;
    lifetimeRef.current = {};
    queueRef.current = null;
  }, [isLocked]);
  // Passive, so a Suspense fallback, which hides the upload for a moment, drops no offer.
  useEffect(
    () => () => {
      lifetimeRef.current = {};
      queueRef.current = null;
    },
    [],
  );
  return { queueRef, lifetimeRef };
}

interface IntakeHold {
  release: Promise<void>;
  open?: () => void;
}

function createHold(): IntakeHold {
  const hold: Partial<IntakeHold> = {};
  const release = new Promise<void>((resolve) => {
    hold.open = resolve;
  });
  return { ...hold, release };
}

/** Holds offers while the upload is paused; one that is removed meanwhile never releases them. */
function useIntakeHold(isPaused: boolean) {
  const holdRef = useRef<IntakeHold | null>(null);
  useLayoutEffect(() => {
    if (isPaused) {
      holdRef.current ??= createHold();
      return;
    }
    holdRef.current?.open?.();
    holdRef.current = null;
  }, [isPaused]);
  return () => holdRef.current?.release ?? null;
}

/**
 * Checks offered files, reports the refusals and hands on the accepted ones, and judges a drag
 * before the drop. `listed` describes the owner's files. Files handed on stay counted against `maxFiles`
 * until the owner gives a new `files` list, however often the upload renders itself, so offers
 * made before the owner lists them never pass the limit together. An offer made while an earlier
 * one still waits for a file read or `validateFile` is checked once the earlier one is handed on, and the latest
 * offer's refusals are the ones shown. Offers still waiting when the upload unmounts or becomes
 * disabled or read-only are abandoned: they call nothing and show nothing. While it is paused they
 * wait, and are handed on or refused once the pause ends.
 */
export function useFileIntake(props: FileUploadProps & { isPaused: boolean }, listed: ListedFiles) {
  const { allowsMultiple, acceptDirectory, isDisabled, isReadOnly } = props;
  const isLocked = Boolean(isDisabled || isReadOnly);
  const { acceptedFileTypes, maxSize, minSize, maxFiles, validateFile } = props;
  const rules: FileRules = { acceptedFileTypes, maxSize, minSize, maxFiles, validateFile };
  const [rejections, setRejections] = useState<FileRejection[]>([]);
  const [readFailure, setReadFailure] = useState<{ error: unknown } | null>(null);
  const [isDragAcceptable, setDragAcceptable] = useState(true);
  const { count, readHeld, reserve } = useIntakeCount(listed);
  const { queueRef, lifetimeRef } = useIntakeLifetime(isLocked);
  const waitForRelease = useIntakeHold(props.isPaused);
  const callbacks = useLatest(props);
  const isMultiple = Boolean(allowsMultiple || acceptDirectory);
  const rejectsMultiple = !isMultiple && props.multipleFileBehavior === 'reject';
  const readRemaining = () => (callbacks.current.maxFiles ?? Infinity) - readHeld();
  const report = (result: FilePartition) => {
    setReadFailure(null);
    reserve(result.accepted.length);
    setRejections(result.rejections);
    if (result.rejections.length > 0) callbacks.current.onReject?.(result.rejections);
    if (result.accepted.length > 0) callbacks.current.onSelect(result.accepted);
  };
  const judge = (offered: readonly File[], owner: WeakKey): Promise<void> | undefined => {
    if (owner !== lifetimeRef.current) return undefined;
    if (rejectsMultiple && offered.length > 1) {
      report({ accepted: [], rejections: offered.map((file) => ({ file, reason: 'count' })) });
      return undefined;
    }
    const files = isMultiple ? offered : offered.slice(0, 1);
    const outcome = partitionFiles(files, rules, {
      isCurrent: () => owner === lifetimeRef.current,
      readRemaining,
      waitForRelease,
      report: (result) => {
        if (owner === lifetimeRef.current) report(result);
      },
    });
    return isThenable(outcome) ? outcome.then(() => undefined) : undefined;
  };
  const receive = (files: readonly File[] | Promise<File[]>) => {
    const offered = readOffer(files);
    if (isLocked) return;
    const owner = lifetimeRef.current;
    const settle = (offer: IntakeOffer): Promise<void> | undefined => {
      if (owner !== lifetimeRef.current) return undefined;
      const release = waitForRelease();
      if (release) return release.then(() => settle(offer));
      if ('files' in offer) return judge(offer.files, owner);
      setRejections([]);
      setReadFailure({ error: offer.error });
      callbacks.current.onError?.(offer.error);
      return undefined;
    };
    const run = () => (isThenable(offered) ? offered.then(settle) : settle(offered));
    const outcome = queueRef.current ? queueRef.current.then(run, run) : run();
    if (!outcome) return;
    const settled: Promise<void> = outcome.finally(() => {
      if (queueRef.current === settled) queueRef.current = null;
    });
    queueRef.current = settled;
  };
  return {
    isFull: count >= (maxFiles ?? Infinity),
    readIsFull: () => readRemaining() <= 0,
    rejections,
    readFailure,
    isDragAcceptable,
    receive,
    onDragEnter: (event: DragEvent) => {
      const items = readDraggedItems(event);
      const behavior = isMultiple ? 'all' : (props.multipleFileBehavior ?? 'first');
      setDragAcceptable(canAcceptDrag(items, rules, { held: readHeld(), behavior }));
    },
  };
}
