'use client';

import { createContext, type ReactNode, use, useCallback, useState } from 'react';
import { createHooks } from '../../core/hooks.js';
import { Text, UNSTABLE_ToastContent as AriaToastContent } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { type Announce, useAnnounce } from '../announcer/announcer.js';
import type { ToastContent, ToastTone } from './toast-queue.js';

export const toastHooks = createHooks('toast', [
  'icon',
  'spinner',
  'content',
  'title',
  'description',
  'action',
  'close',
]);

/** Whether a toast of `tone` interrupts the reader (`role="alert"`). */
function isAssertive(tone: ToastTone): boolean {
  return tone === 'warning' || tone === 'danger';
}

/**
 * The announcer of the `ToastRegion` the toast shows in. A live region added to the page together
 * with its text is skipped by several screen readers, so a polite toast in a region announces its
 * first text through this announcer, which is mounted with the region and stays, and its content
 * becomes a live region only once it is on the page, for later updates.
 */
const ToastAnnounceContext = createContext<Announce | null>(null);

/** The toast's live region: its title and, when set, its description. */
export function ToastText({
  tone,
  title,
  description,
}: Pick<ToastContent, 'title' | 'description'> & { tone: ToastTone }) {
  const announce = use(ToastAnnounceContext);
  const [isLive, setIsLive] = useState(!announce || isAssertive(tone));
  // Once on the page: the first text goes to the announcer, then the content is a live region.
  const contentRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node || isLive) return;
      const text = Array.from(node.children, (part) => part.textContent?.trim())
        .filter(Boolean)
        .join(' ');
      if (text && announce) announce(text);
      setIsLive(true);
    },
    [announce, isLive],
  );
  const role = isAssertive(tone) ? 'alert' : isLive ? 'status' : undefined;
  return (
    <AriaToastContent {...toastHooks.slot('content')} ref={contentRef} role={role}>
      <Text slot="title" className={toastHooks.slotClass('title')}>
        {title}
      </Text>
      {isEmptyNode(description) ? null : (
        <Text slot="description" className={toastHooks.slotClass('description')}>
          {description}
        </Text>
      )}
    </AriaToastContent>
  );
}

/** Gives the region's toasts its announcer. */
export function ToastRegionAnnouncer({ children }: { children: ReactNode }) {
  return <ToastAnnounceContext value={useAnnounce()}>{children}</ToastAnnounceContext>;
}
