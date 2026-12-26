'use client';

import { type KeyboardEvent, memo, useId } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, timelineStrings } from '../../core/strings/index.js';
import { useLocale, useNumberFormatter } from '../../primitives/index.js';
import { getDateFormatter } from '../../utils/intl-format.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { AvatarGroup } from '../avatar-group/avatar-group.js';
import {
  type ItemDays,
  readTimelineProgress,
  resolveKeyboardChange,
  type TimelineItem,
  type TimelineRange,
  type TimelineScale,
  toInlineStart,
} from './timeline-geometry.js';
import { timelineHooks as hooks } from './timeline-hooks.js';
import { TimelineItemLabel } from './timeline-item-label.js';
import { type TimelineItemMenuOptions, useItemMenu } from './timeline-item-menu.js';
import type { ItemPredecessors, PlacedItem } from './timeline-layout.js';
import { type RegisterTimelineItem, useItemRegistration } from './use-item-focus.js';
import { useTimelineDrag } from './use-timeline-drag.js';

interface TimelineItemButtonProps {
  placed: PlacedItem;
  predecessors: ItemPredecessors | undefined;
  scale: TimelineScale;
  dayWidth: number;
  /** Whether the reader may move the item, and resize a bar from one end. */
  canMove: boolean;
  canResize: boolean;
  isSelectable: boolean;
  isSelected: boolean;
  onToggle: (id: Key) => void;
  menu: TimelineItemMenuOptions;
  onDraft: (days: ItemDays | null) => void;
  onCommit: (item: TimelineItem, days: ItemDays) => void;
  /** The host's range, which keys and drags keep the item in, if it gives one. */
  bounds: TimelineRange | undefined;
  /** Records the item's button, so focus can return to it or move to it. */
  register: RegisterTimelineItem;
}

/** The text that describes an item: its days, progress, predecessors and how to move it. */
function useItemDescription(
  placed: PlacedItem,
  predecessors: ItemPredecessors | undefined,
  { canMove, canResize }: { canMove: boolean; canResize: boolean },
): string {
  const strings = useText(commonStrings, contentStrings, timelineStrings);
  const days = getDateFormatter(useLocale().locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const percent = useNumberFormatter({ style: 'percent' });
  const formatDay = (date: string) => days.format(new Date(date));
  const { read } = placed;
  const progress = readTimelineProgress(placed.item);
  // The keys an item answers: a milestone has no end to change.
  const resizes = canResize && read.kind === 'bar';
  const single = canMove ? 'move' : resizes ? 'resize' : null;
  const edits = canMove && resizes ? 'both' : single;
  const parts = [
    read.kind === 'milestone'
      ? strings.timelineMilestone(formatDay(read.start))
      : strings.timelineDates({ start: formatDay(read.start), end: formatDay(read.end) }),
    progress === undefined ? '' : strings.timelineProgress(percent.format(progress)),
    predecessors ? strings.timelineDependsOn(predecessors.names) : '',
    predecessors?.hasConflict ? strings.timelineConflict : '',
    placed.item.assignees?.length
      ? strings.timelineAssignedTo(placed.item.assignees.map((person) => person.name))
      : '',
    edits ? strings.timelineKeyboardHint(edits) : '',
  ];
  return parts.filter(Boolean).join('. ');
}

/** The avatars of an item's assignees, decorative: the item's description names them. */
function ItemAssignees({ people }: { people: TimelineItem['assignees'] }) {
  if (!people?.length) return null;
  return (
    <span {...hooks.slot('assignees')} aria-hidden="true">
      <AvatarGroup
        people={people.map((person) => ({ ...person, id: toKeyIdentity(person.id) }))}
        size="xs"
        maxVisible={2}
      />
    </span>
  );
}

/**
 * The key handler that edits an item: plain arrows move it, Shift with arrows resize a bar; other
 * chords and composing keys pass by.
 */
function useItemKeys(options: {
  item: TimelineItem;
  read: PlacedItem['read'];
  scale: TimelineScale;
  isRtl: boolean;
  canMove: boolean;
  canResize: boolean;
  onCommit: TimelineItemButtonProps['onCommit'];
  bounds: TimelineRange | undefined;
}) {
  const { item, read, scale, isRtl, canMove, canResize, onCommit, bounds } = options;
  return (event: KeyboardEvent<HTMLElement>) => {
    const key = { key: event.key, shiftKey: event.shiftKey, isRtl };
    const isAllowed = event.shiftKey ? canResize : canMove;
    const isEditKey = isAllowed && isFreeEditKey(event.nativeEvent);
    const days = isEditKey ? resolveKeyboardChange(read, key, { scale, bounds }) : null;
    if (!days) return;
    event.preventDefault();
    if (days.start !== read.start || days.end !== read.end) onCommit(item, days);
  };
}

/**
 * A bar or milestone: a button named by the item's label and described by its days, which moves by
 * pointer drag and arrow keys and, for a bar, resizes from its handles and with Shift and arrows.
 * Memoized: a drag step, a selection or a hover elsewhere leaves it alone.
 */
export const TimelineItemButton = /* @__PURE__ */ memo(function TimelineItemButton({
  placed,
  predecessors,
  scale,
  dayWidth,
  canMove,
  canResize,
  isSelectable,
  isSelected,
  onToggle,
  menu,
  onDraft,
  onCommit,
  bounds,
  register,
}: TimelineItemButtonProps) {
  const descriptionId = useId();
  const { item, read, source, left, right } = placed;
  const isEditable = canMove || canResize;
  const description = useItemDescription(placed, predecessors, { canMove, canResize });
  const isRtl = useLocale().direction === 'rtl';
  const edit = { read, isRtl, canMove, canResize, bounds };
  const drag = useTimelineDrag({
    ...edit,
    source,
    dayWidth,
    onDraft,
    onCommit: (days) => onCommit(item, days),
  });
  const progress = readTimelineProgress(placed.item);
  const isBar = read.kind === 'bar';
  const onKeyDown = useItemKeys({ ...edit, item, scale, onCommit });
  const ref = useItemRegistration(register, item.id);
  const itemMenu = useItemMenu(item, menu, { onKeyDown, ref });
  return (
    <>
      <button
        type="button"
        {...hooks.slot('item', {
          kind: read.kind,
          tone: item.tone ?? 'neutral',
          selected: isSelectable && isSelected,
          dragging: drag.isDragging,
          readonly: !isEditable,
          conflict: predecessors?.hasConflict,
        })}
        style={{
          position: 'absolute',
          ...toInlineStart(left, isRtl),
          width: isBar ? right - left : undefined,
          touchAction: isEditable ? 'pan-y' : undefined,
        }}
        aria-describedby={descriptionId}
        aria-pressed={isSelectable ? isSelected : undefined}
        onClick={(event) => {
          // Keyboard and assistive presses can occur even when an abandoned drag never clicked.
          if ((event.detail === 0 || !drag.consumeDrag()) && isSelectable) onToggle(item.id);
        }}
        {...drag.handlers}
        {...itemMenu.targetProps}
      >
        {progress === undefined ? null : (
          <span {...hooks.slot('progress')} style={{ width: `${progress * 100}%` }} />
        )}
        <TimelineItemLabel placed={placed} />
        <ItemAssignees people={item.assignees} />
        {isBar && canResize ? (
          <>
            <span {...hooks.slot('handle', { edge: 'start' })} />
            <span {...hooks.slot('handle', { edge: 'end' })} />
          </>
        ) : null}
        <span id={descriptionId} hidden>
          {description}
        </span>
      </button>
      {itemMenu.menu}
    </>
  );
});
