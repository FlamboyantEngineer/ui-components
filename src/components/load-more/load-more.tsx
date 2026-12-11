'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createHooks, mergeClassNames } from '../../core/hooks.js';
import type { BaseProps, CallbackResult, ControlSize, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { normalizeCount } from '../../utils/count.js';
import { isThenable } from '../../utils/is-thenable.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { useInView } from '../../utils/use-in-view.js';
import { useLatest } from '../../utils/use-latest.js';
import {
  Button,
  type ButtonProps,
  type ButtonVariant,
  usePendingAction,
} from '../button/button.js';
import { isWithinReach, readContentExtent } from './load-progress.js';

export interface LoadMoreProps
  extends
    Pick<ButtonProps, 'isPending' | 'isDisabled' | 'pendingLabel'>,
    BaseProps,
    RefProps<HTMLButtonElement> {
  /**
   * Requests the next page. The caller owns cursors, requests and errors. When it returns a promise,
   * the control is pending until the promise settles.
   */
  onLoadMore?: (() => CallbackResult) | undefined;
  /** Receives a failed `onLoadMore`, a throw or a rejected promise; without it the error is rethrown. */
  onLoadMoreError?: ButtonProps['onError'];
  /** An authoritative count of entries left to load, shown as "(N remaining)". Omit when unknown. */
  remainingCount?: number | undefined;
  /** Names the collection after the visible text in the accessible name, e.g. "messages". */
  itemLabel?: string | undefined;
  /** The visible action text. Defaults to the provider's `loadMore` string. */
  label?: string | undefined;
  /** Emphasis. Defaults to `secondary`. */
  variant?: ButtonVariant | undefined;
  /** Block size. Defaults to `sm`. */
  size?: ControlSize | undefined;
  /** Also request the next page whenever the control is in view and idle, for endless scrolling. */
  autoLoad?: boolean | undefined;
  /**
   * With `autoLoad`, load ahead: count the control as in view while it is within this many heights
   * of its scrolling container below the visible area, as React Aria's `scrollOffset`.
   */
  scrollOffset?: number | undefined;
}

const hooks = createHooks('load-more');

/** The visible text: the label, then the remaining count when it is a known, nonnegative number. */
function toVisibleText(
  label: string,
  remainingCount: number | undefined,
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings]>,
) {
  const remaining =
    remainingCount !== undefined && remainingCount >= 0
      ? normalizeCount(remainingCount)
      : undefined;
  return remaining === undefined ? label : strings.loadMoreWithRemaining(label, remaining);
}

/**
 * Runs `onLoadMore` from a press, or each time the control comes into view, pending until it
 * settles. While it stays in reach, it loads again after each request that changed the content
 * (the extent of its scrolling container), so a page that leaves the control in view, as when
 * loading ahead, is followed by the next one; a request that added nothing, or failed, loads again
 * only when the reader brings the control back into view or presses it.
 */
function useLoadRequests({
  onLoadMore,
  onLoadMoreError,
  isPending,
  isDisabled,
  autoLoad,
  scrollOffset,
  button,
}: Pick<
  LoadMoreProps,
  'onLoadMore' | 'onLoadMoreError' | 'isPending' | 'autoLoad' | 'scrollOffset'
> & {
  isDisabled: boolean;
  button: HTMLButtonElement | null;
}) {
  const { pending, run, isBusy } = usePendingAction({
    isPending,
    isDisabled,
    onError: onLoadMoreError,
  });
  const isEnabled = Boolean(autoLoad) && !isDisabled;
  const isInView = useInView(button, { enabled: isEnabled, scrollOffset });
  const request = useCallback(() => run(onLoadMore), [run, onLoadMore]);
  const latest = useLatest({ run, onLoadMore, isBusy, isEnabled, scrollOffset });
  /** The content's extent when the automatic request still being followed started. */
  const startExtent = useRef<string | undefined>(undefined);
  /** Cancels the follow frame still waiting, so none runs after the control left the page. */
  const cancelFollow = useRef<(() => void) | undefined>(undefined);

  const auto = useMemo(() => {
    const view = button?.ownerDocument.defaultView;
    if (!button || !view) return undefined;
    /** After a frame, once the request settled: loads again when it changed what is in reach. */
    function follow() {
      if (!button || !view) return;
      cancelFollow.current?.();
      const frame = view.requestAnimationFrame(() => {
        cancelFollow.current = undefined;
        const before = startExtent.current;
        if (before === undefined || latest.current.isBusy()) return;
        startExtent.current = undefined;
        const { isEnabled: enabled, scrollOffset: offset } = latest.current;
        if (!enabled || !button.isConnected || readContentExtent(button) === before) return;
        if (isWithinReach(button, offset)) requestInView();
      });
      cancelFollow.current = () => {
        view.cancelAnimationFrame(frame);
        cancelFollow.current = undefined;
      };
    }
    /** Requests the next page as the control comes into reach, and follows it once it settles. */
    function requestInView() {
      if (!button) return;
      startExtent.current = readContentExtent(button);
      latest.current.run(() => {
        const result = latest.current.onLoadMore?.();
        if (!isThenable(result)) {
          follow();
          return result;
        }
        const settled = Promise.resolve(result);
        // A failed request is not followed: it loads again when the reader comes back to it.
        settled.then(follow, () => {
          startExtent.current = undefined;
        });
        return settled;
      });
    }
    return { follow, requestInView };
  }, [button, latest]);

  // A frame still waiting for the previous control, or for one that left the page, never runs.
  useEffect(
    () => () => {
      cancelFollow.current?.();
      startExtent.current = undefined;
    },
    [auto],
  );
  useEffect(() => {
    if (isInView) auto?.requestInView();
  }, [isInView, auto]);
  // A host that keeps `isPending` itself settles the request when it clears it.
  useEffect(() => {
    if (!pending) auto?.follow();
  }, [pending, auto]);

  return { pending, request };
}

/** One control that fetches the next page of a collection, on press or as it scrolls into view. */
export function LoadMore({
  onLoadMore,
  onLoadMoreError,
  isPending,
  isDisabled = false,
  autoLoad = false,
  scrollOffset,
  remainingCount,
  itemLabel,
  label,
  variant = 'secondary',
  size = 'sm',
  className,
  ref,
  ...rest
}: LoadMoreProps) {
  const strings = useText(commonStrings, contentStrings);
  const text = toVisibleText(label ?? strings.loadMore, remainingCount, strings);
  const collection = itemLabel?.trim();
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const buttonRef = useMemo(() => mergeRefs<HTMLButtonElement>(setButton, ref), [ref]);
  const { pending, request } = useLoadRequests({
    onLoadMore,
    onLoadMoreError,
    isPending,
    isDisabled,
    autoLoad,
    scrollOffset,
    button,
  });

  return (
    <Button
      {...rest}
      ref={buttonRef}
      className={mergeClassNames(hooks.className, className)}
      type="button"
      variant={variant}
      size={size}
      isDisabled={isDisabled}
      isPending={pending}
      aria-label={collection ? strings.loadMoreOf(text, collection) : undefined}
      onPress={onLoadMore ? request : undefined}
    >
      {text}
    </Button>
  );
}
