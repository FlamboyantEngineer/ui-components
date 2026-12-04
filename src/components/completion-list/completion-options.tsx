'use client';

// The completion list's options: each item an option the pointer activates and presses without
// taking focus from the editor, neighbouring items of a group under its heading.

import { type MouseEvent, type PointerEvent, useRef } from 'react';
import { useHover, usePress } from '../../primitives/index.js';
import { mergeProps } from '../../utils/merge-props.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { Icon, toIconProps } from '../icon/icon.js';
import type { CompletionListItem, CompletionListProps } from './completion-list.js';
import { completionListHooks as hooks } from './completion-list-hooks.js';
import { getCompletionOptionId } from './completion-option-id.js';

function CompletionOption({
  item,
  listId,
  props,
  documentationId,
}: {
  item: CompletionListItem;
  listId: string;
  props: CompletionListProps;
  documentationId: string | undefined;
}) {
  const isActive = item.id === props.activeKey;
  const acceptsPointer = useRef(false);
  const { pressProps } = usePress({
    // A press inserts the option without taking focus from the editor.
    preventFocusOnPress: true,
    onPress: () => props.onAction(item.id),
  });
  const { hoverProps } = useHover({
    onHoverStart: () => {
      acceptsPointer.current = true;
    },
    onHoverEnd: () => {
      acceptsPointer.current = false;
    },
  });
  const activate = () => {
    if (acceptsPointer.current && !isActive) props.onActiveKeyChange?.(item.id);
  };
  return (
    <div
      {...mergeProps(pressProps, hoverProps, {
        // Nor its caret: a press does not move the document's selection into the option.
        onMouseDown: (event: MouseEvent) => event.preventDefault(),
      })}
      // Layout can move an option beneath a resting pointer and emit enter without movement.
      onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
        if (
          typeof globalThis.PointerEvent !== 'undefined' &&
          (event.pointerType === 'mouse' || event.pointerType === 'pen')
        )
          activate();
      }}
      onMouseMove={() => {
        if (typeof globalThis.PointerEvent === 'undefined') activate();
      }}
      {...hooks.slot('option', { focused: isActive, kind: item.kind })}
      id={getCompletionOptionId(listId, item.id)}
      role="option"
      aria-selected={isActive}
      aria-describedby={isActive ? documentationId : undefined}
    >
      {props.renderItem ? (
        props.renderItem(item, { isActive })
      ) : (
        <>
          {item.icon ? (
            <Icon {...toIconProps(item.icon)} className={hooks.slotClass('icon')} />
          ) : null}
          <span {...hooks.slot('label')}>{item.label}</span>
          {/* The space keeps the label and the description apart in the option's name. */}
          {item.description ? ' ' : null}
          {item.description ? <span {...hooks.slot('description')}>{item.description}</span> : null}
        </>
      )}
    </div>
  );
}

/** The items in runs of neighbours that share a group; items without one run on their own. */
function groupRuns(items: readonly CompletionListItem[]) {
  const runs: { group: string | undefined; items: CompletionListItem[] }[] = [];
  for (const item of items) {
    const last = runs.at(-1);
    if (last && item.group !== undefined && last.group === item.group) last.items.push(item);
    else runs.push({ group: item.group, items: [item] });
  }
  return runs;
}

/** The options of the items, each group of neighbours in a group under its heading. */
export function CompletionOptions({
  items,
  listId,
  props,
  documentationId,
}: {
  items: readonly CompletionListItem[];
  listId: string;
  props: CompletionListProps;
  documentationId: string | undefined;
}) {
  return groupRuns(items).flatMap((run, index) => {
    const options = run.items.map((item) => (
      <CompletionOption
        key={toKeyIdentity(item.id)}
        item={item}
        listId={listId}
        props={props}
        documentationId={documentationId}
      />
    ));
    if (run.group === undefined) return options;
    const headerId = `${listId}-group-${String(index)}`;
    return [
      <div key={headerId} {...hooks.slot('group')} role="group" aria-labelledby={headerId}>
        <div {...hooks.slot('group-header')} id={headerId} role="presentation">
          {run.group}
        </div>
        {options}
      </div>,
    ];
  });
}
