'use client';

// One card of a board's cell: its row's keys and the caller's content.

import { type ComponentProps, type KeyboardEvent, memo } from 'react';
import type { Key } from '../../core/props.js';
import { isElement } from '../../utils/is-element.js';
import { isTextControlKey } from '../../utils/text-control-keys.js';
import { isMoveChord } from '../../utils/use-reorder-drag-and-drop.js';
import type { BoardCellOptions } from './board-cell.js';

/** Whether a keydown's target is in a nested collection's row, such as a board drawn in the card. */
function isNestedKey(event: KeyboardEvent<HTMLElement>): boolean {
  const { target, currentTarget } = event;
  return !isElement(target) || target.closest('[role="row"]') !== currentTarget;
}

/**
 * Draws a card's row. React Aria's row capture, which moves focus between the card's controls, does
 * not take a text control's key, a key from a nested collection's row, or (while the board takes
 * card moves) a move chord. A text control's key stops at the row, so neither the board nor the
 * grid's navigation and typeahead take it, and its default editing goes ahead; Tab and Escape pass. A move chord reaches the board on
 * the way back up, after a widget in the card has had it and left it alone (not `preventDefault`).
 */
export function createCardRow(
  key: Key,
  {
    keyShortcuts,
    onCardKeyDown,
    isHandleDrag,
  }: Pick<BoardCellOptions<unknown>, 'keyShortcuts' | 'onCardKeyDown' | 'isHandleDrag'>,
) {
  return ({ draggable, ...domProps }: ComponentProps<'div'>) => (
    <div
      {...domProps}
      // With handle drags the card is draggable only while its handle is pressed (armHandleDrag).
      draggable={isHandleDrag ? undefined : draggable}
      aria-keyshortcuts={keyShortcuts}
      onKeyDownCapture={(event) => {
        if (isTextControlKey(event) || isNestedKey(event)) return;
        if (onCardKeyDown && isMoveChord(event) && event.key.startsWith('Arrow')) return;
        domProps.onKeyDownCapture?.(event);
      }}
      onKeyDown={(event) => {
        if (isTextControlKey(event)) {
          event.stopPropagation();
          return;
        }
        const isOwn = !event.defaultPrevented && !isNestedKey(event);
        if (isOwn && onCardKeyDown?.(event, key)) return;
        domProps.onKeyDown?.(event);
      }}
    />
  );
}

interface BoardCardContentProps<T> {
  item: T;
  isColumnCollapsed: boolean;
  renderCard: BoardCellOptions<T>['renderCard'];
}

function BoardCardContentElement<T>({
  item,
  isColumnCollapsed,
  renderCard,
}: BoardCardContentProps<T>) {
  return renderCard(item, { isColumnCollapsed });
}

/** The caller's content of a card, drawn again only for another item, state or `renderCard`. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo drops the generic signature; the wrapped component keeps it
export const BoardCardContent = /* @__PURE__ */ memo(
  BoardCardContentElement,
) as typeof BoardCardContentElement;
