'use client';

import { type ReactNode, useId } from 'react';
import { ArrowDownGlyph, ArrowUpGlyph } from '../../core/glyphs.js';
import type { RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatStrings, contentStrings } from '../../core/strings/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Button } from '../button/button.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import { TranscriptItemContext } from './transcript-context.js';
import type { TranscriptOrder } from './transcript-heights.js';
import { transcriptHooks as hooks } from './transcript-hooks.js';
import type { TranscriptItem } from './transcript-items.js';
import type { WindowModel } from './transcript-window.js';

interface TranscriptJumpProps extends RefProps<HTMLButtonElement> {
  count: number;
  onJump: () => void;
}

/** One child, telling the message inside which child it is. */
function renderItem(item: TranscriptItem) {
  return (
    <TranscriptItemContext key={`item:${item.key}`} value={item.key}>
      {item.node}
    </TranscriptItemContext>
  );
}

/**
 * The children to draw: every one, or with virtualization the mounted ones, with a spacer as tall
 * as each run of unmounted children between them.
 */
export function renderTranscriptItems(
  {
    items,
    mounted,
    order,
  }: {
    items: readonly TranscriptItem[];
    mounted: readonly number[] | null;
    order: TranscriptOrder;
  },
  model: WindowModel,
): ReactNode[] {
  if (!mounted) return items.map(renderItem);
  const nodes: ReactNode[] = [];
  const pushGap = (start: number, end: number) => {
    if (end <= start) return;
    const height = model.gapHeight(order, start, end);
    nodes.push(<div key={`gap:${start}`} ref={model.spacerRef} style={{ height }} />);
  };
  let next = 0;
  for (const index of mounted) {
    pushGap(next, index);
    nodes.push(renderItem(requireDefined(items[index])));
    next = index + 1;
  }
  pushGap(next, items.length);
  return nodes;
}

/** The control shown while the reader is away from the bottom, counting what arrived meanwhile. */
export function TranscriptJumpButton({ ref, count, onJump }: TranscriptJumpProps) {
  const strings = useText(chatStrings, contentStrings);
  if (count === 0) {
    return (
      <Button
        ref={ref}
        className={hooks.slotClass('jump')}
        size="sm"
        icon={ArrowDownGlyph}
        label={strings.jumpToLatest}
        onPress={onJump}
      />
    );
  }
  return (
    <Button
      ref={ref}
      className={hooks.slotClass('jump')}
      size="sm"
      startIcon={ArrowDownGlyph}
      onPress={onJump}
    >
      {strings.newMessageCount(count)}
    </Button>
  );
}

/** The bar shown while the first unread message is above the view, with a control to jump to it. */
export function TranscriptUnreadBar({ ref, count, onJump }: TranscriptJumpProps) {
  const strings = useText(chatStrings, contentStrings);
  const countId = useId();
  return (
    <div {...hooks.slot('unread')}>
      <span id={countId}>{strings.unreadMessageCount(count)}</span>
      <Button
        ref={ref}
        size="sm"
        startIcon={ArrowUpGlyph}
        aria-describedby={countId}
        onPress={onJump}
      >
        {strings.jumpToUnread}
      </Button>
    </div>
  );
}

/**
 * The place above the messages while older ones remain, holding the indicator while they load. It
 * stays while older messages remain, so the indicator appearing never moves the messages.
 */
export function TranscriptHistory({ isLoading }: { isLoading: boolean }) {
  const strings = useText(chatStrings, contentStrings);
  return (
    <div {...hooks.slot('history')}>
      {isLoading ? <Spinner size="sm" label={strings.loadingOlderMessages} /> : null}
    </div>
  );
}
