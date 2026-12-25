'use client';

import { useCallback, useContext, useRef, useSyncExternalStore } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { CloseGlyph } from '../../core/glyphs.js';
import { createHooks, measuredProperty } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { getToneGlyph } from '../../core/tone-glyphs.js';
import {
  type QueuedToast,
  UNSTABLE_Toast as AriaToast,
  UNSTABLE_ToastList as AriaToastList,
  UNSTABLE_ToastQueue as AriaToastQueue,
  UNSTABLE_ToastRegion as AriaToastRegion,
  UNSTABLE_ToastStateContext as ToastStateContext,
  useLocale,
} from '../../primitives/index.js';
import { mergeProps } from '../../utils/merge-props.js';
import { resolveOverlayEdge } from '../../utils/overlay-edge.js';
import { useEnterExit } from '../../utils/use-enter-exit.js';
import { Announcer } from '../announcer/announcer.js';
import { Button } from '../button/button.js';
import { Icon, toIconProps } from '../icon/icon.js';
import { useLayerZIndex } from '../portal/portal.js';
import {
  createQueueOverStore,
  getToastLifecycle,
  type ToastContent,
  type ToastQueue,
  type ToastQueueOptions,
} from './toast-queue.js';
import {
  ToastStackProvider,
  type ToastStackSettings,
  useIsStackPaused,
  useStackExpanded,
  useToastStack,
  useToastStackPosition,
} from './toast-stack.js';
import { toastHooks, ToastRegionAnnouncer, ToastText } from './toast-text.js';
import { useToastPresence, useToastSnapshot, useToastTimer } from './use-toast-lifecycle.js';
import { useToastSwipe } from './use-toast-swipe.js';

export type {
  ToastAction,
  ToastAddOptions,
  ToastContent,
  ToastPromiseContents,
  ToastQueue,
  ToastQueueOptions,
  ToastTone,
  ToastUpdateOptions,
} from './toast-queue.js';
import { commonStrings } from '../../core/strings/index.js';
import { Spinner } from '../progress-bar/progress-bar.js';
export type { ToastStackSettings } from './toast-stack.js';

export interface ToastRegionProps
  extends RefProps<HTMLDivElement>, ToastStackSettings, AriaLabellingProps, BaseProps {
  /** The queue whose toasts the region shows. */
  queue: ToastQueue;
}

const regionHooks = createHooks('toast-region');
const listHooks = createHooks('toast-list');

/** The building block's queue behind each library queue. */
const ariaQueues = new WeakMap<ToastQueue, AriaToastQueue<ToastContent>>();

function getAriaQueue(queue: ToastQueue): AriaToastQueue<ToastContent> {
  const ariaQueue = ariaQueues.get(queue);
  if (!ariaQueue) throw new Error('A toast queue must come from createToastQueue.');
  return ariaQueue;
}

/** The building block queue's visible toasts, following its changes. */
function useVisibleToasts(ariaQueue: AriaToastQueue<ToastContent>) {
  const subscribe = useCallback(
    (onChange: () => void) => ariaQueue.subscribe(onChange),
    [ariaQueue],
  );
  const getSnapshot = () => ariaQueue.visibleToasts;
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function renderToast({ toast }: { toast: QueuedToast<ToastContent> }) {
  return <Toast toast={toast} />;
}

function ToastActionButton({
  label,
  isOpen,
  onPress,
}: {
  label: string;
  isOpen: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      variant="tertiary"
      size="sm"
      className={toastHooks.slotClass('action')}
      isDisabled={!isOpen}
      focusableWhenDisabled
      onPress={onPress}
    >
      {label}
    </Button>
  );
}

/**
 * One toast: tone glyph (or a busy indicator while pending), title, optional description, optional
 * action and a dismiss button. It renders inside a `ToastRegion`, which supplies its queue; it
 * follows in-place updates, plays its enter and exit, and can be swiped away.
 */
function Toast({ toast }: { toast: QueuedToast<ToastContent> }) {
  const strings = useText(commonStrings);
  const state = useContext(ToastStateContext);
  const lifecycle = getToastLifecycle(toast.content);
  const snapshot = useToastSnapshot(lifecycle);
  const ref = useRef<HTMLDivElement>(null);
  const { isMounted, isEntering, isExiting } = useEnterExit(ref, snapshot.isOpen);
  useToastPresence(lifecycle, isMounted);
  const { index, offset, swipeThreshold, ...stack } = useToastStackPosition(toast.key, ref);
  const { direction } = useLocale();
  const swipeDirection = resolveOverlayEdge(stack.swipeDirection, direction);
  const swipe = useToastSwipe({
    direction: swipeDirection,
    threshold: swipeThreshold,
    onDismiss: () => state?.close(toast.key),
  });
  const isStackPaused = useIsStackPaused();
  useToastTimer(lifecycle, snapshot, isStackPaused || swipe.isSwiping);
  if (!isMounted) return null;

  const { tone = 'info', title, description, icon, action, isPending = false } = snapshot.content;
  const data = {
    tone,
    pending: isPending,
    entering: isEntering,
    exiting: isExiting,
    swiping: swipe.isSwiping,
    swipeDirection,
  };
  const style = {
    ...measuredProperty('toast-index', String(index)),
    ...measuredProperty('toast-offset', offset),
    ...swipe.style,
  };
  return (
    <AriaToast
      {...swipe.swipeProps}
      ref={ref}
      toast={toast}
      style={style}
      {...toastHooks.root({ data })}
    >
      {isPending ? (
        <Spinner size="sm" className={toastHooks.slotClass('spinner')} />
      ) : (
        <Icon
          {...toIconProps(icon ?? getToneGlyph(tone))}
          className={toastHooks.slotClass('icon')}
        />
      )}
      <ToastText tone={tone} title={title} description={description} />
      {action ? (
        <ToastActionButton
          label={action.label}
          isOpen={snapshot.isOpen}
          onPress={lifecycle.runAction}
        />
      ) : null}
      <Button
        slot="close"
        icon={CloseGlyph}
        label={strings.dismiss}
        size="sm"
        className={toastHooks.slotClass('close')}
      />
    </AriaToast>
  );
}

/**
 * The live region for a queue: a landmark (reachable with F6) portalled into the overlay container
 * on the `toast` layer while it has toasts, pausing every timer and publishing `data-expanded` while
 * it is hovered or holds focus, and pausing the timers while its page is hidden.
 */
export function ToastRegion({
  queue,
  swipeDirection,
  swipeThreshold,
  className,
  ...rest
}: ToastRegionProps) {
  const ariaQueue = getAriaQueue(queue);
  const hasToasts = useVisibleToasts(ariaQueue).length > 0;
  const { isExpanded, isPaused, regionProps } = useStackExpanded(hasToasts);
  const stack = useToastStack({ swipeDirection, swipeThreshold }, isPaused);
  const zIndex = useLayerZIndex('toast');
  const description = {
    'aria-describedby': rest['aria-describedby'],
    'aria-details': rest['aria-details'],
  };
  return (
    // React Aria's own mark, so an open modal does not hide the announcer with the page around it.
    <Announcer data-live-announcer="true">
      <ToastRegionAnnouncer>
        <ToastStackProvider value={stack}>
          <AriaToastRegion
            {...rest}
            queue={ariaQueue}
            {...regionHooks.root({ className, data: { expanded: isExpanded } })}
            style={{ zIndex }}
            // React Aria's region forwards no focus handlers and no description, so they join its
            // props here.
            render={(props) => <div {...mergeProps(props, regionProps, description)} />}
          >
            <AriaToastList className={listHooks.className}>{renderToast}</AriaToastList>
          </AriaToastRegion>
        </ToastStackProvider>
      </ToastRegionAnnouncer>
    </Announcer>
  );
}

/**
 * Creates a toast queue: the host renders it in a `ToastRegion` and adds toasts to it from
 * anywhere.
 */
export function createToastQueue(options: ToastQueueOptions = {}): ToastQueue {
  const ariaQueue = new AriaToastQueue<ToastContent>({
    maxVisibleToasts: options.maxVisibleToasts,
  });
  const queue = createQueueOverStore(ariaQueue, options);
  ariaQueues.set(queue, ariaQueue);
  return queue;
}
