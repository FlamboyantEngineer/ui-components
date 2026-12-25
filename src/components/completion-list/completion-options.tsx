'use client';

// The completion list's options: each item an option the pointer activates and presses without
// taking focus from the editor, neighbouring items of a group under its heading.

import {
  memo,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type RefCallback,
  type RefObject,
  useMemo,
  useRef,
} from 'react';
import { useHover, usePress } from '../../primitives/index.js';
import { mergeProps } from '../../utils/merge-props.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useChunkWindow } from '../../utils/use-chunk-window.js';
import { useLatest } from '../../utils/use-latest.js';
import { Icon, toIconProps } from '../icon/icon.js';
import type { CompletionListItem, CompletionListProps } from './completion-list.js';
import { completionListHooks as hooks } from './completion-list-hooks.js';
import { getCompletionOptionId } from './completion-option-id.js';

interface CompletionOptionProps {
  /** Watches the option of a list drawn in chunks. */
  ref: RefCallback<Element> | undefined;
  item: CompletionListItem;
  isActive: boolean;
  listId: string;
  /** The active option's documentation. */
  documentationId: string | undefined;
  /** Where the option is among all the matches, while not all of them are drawn. */
  position: number | undefined;
  size: number | undefined;
  renderItem: CompletionListProps['renderItem'];
  /** The list's callbacks as of its latest render, so new ones do not draw every option again. */
  latest: RefObject<Pick<CompletionListProps, 'onAction' | 'onActiveKeyChange'>>;
}

/** Skips its render while its own props stay, so moving the active option draws two options. */
const CompletionOption = /* @__PURE__ */ memo(function CompletionOption({
  ref,
  item,
  isActive,
  listId,
  documentationId,
  position,
  size,
  renderItem,
  latest,
}: CompletionOptionProps) {
  const acceptsPointer = useRef(false);
  const { pressProps } = usePress({
    // A press inserts the option without taking focus from the editor.
    preventFocusOnPress: true,
    onPress: () => latest.current.onAction(item.id),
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
    if (acceptsPointer.current && !isActive) latest.current.onActiveKeyChange?.(item.id);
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
          'PointerEvent' in globalThis &&
          (event.pointerType === 'mouse' || event.pointerType === 'pen')
        )
          activate();
      }}
      onMouseMove={() => {
        if (!('PointerEvent' in globalThis)) activate();
      }}
      {...hooks.slot('option', { focused: isActive, kind: item.kind })}
      ref={ref}
      id={getCompletionOptionId(listId, item.id)}
      role="option"
      aria-selected={isActive}
      aria-describedby={documentationId}
      aria-posinset={position}
      aria-setsize={size}
    >
      {renderItem ? (
        renderItem(item, { isActive })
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
});

/** Neighbouring items that share a group, or that have none, from the item at `start`. */
interface CompletionRun {
  group: string | undefined;
  start: number;
  items: CompletionListItem[];
}

function groupRuns(items: readonly CompletionListItem[]) {
  const runs: CompletionRun[] = [];
  for (const [index, item] of items.entries()) {
    const last = runs.at(-1);
    if (last && last.group === item.group) last.items.push(item);
    else runs.push({ group: item.group, start: index, items: [item] });
  }
  return runs;
}

/** The part of a chunk of matches a run holds, away from the view: its labels, a line each. */
function CompletionWindow({
  ref,
  items,
}: {
  ref: RefCallback<Element>;
  items: readonly CompletionListItem[];
}) {
  return (
    <div
      ref={ref}
      {...hooks.slot('window')}
      role="presentation"
      aria-hidden="true"
      onMouseDown={(event) => event.preventDefault()}
    >
      {items.map((item) => item.label).join('\n')}
    </div>
  );
}

/**
 * The options of the items, each group of neighbours in a group under its heading. Past 100 they
 * draw in chunks of 50: a chunk away from the view stands in as its labels, and the chunk of the
 * active option always draws, so the editor's active descendant is in the page.
 */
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
  const { activeKey, renderItem } = props;
  const latest = useLatest(props);
  const runs = useMemo(() => groupRuns(items), [items]);
  const active = items.findIndex((item) => item.id === activeKey);
  const chunks = useChunkWindow({ rows: items.length, pinned: active === -1 ? [] : [active] });
  const isWindowed = chunks.count > 1;
  const drawOption = (item: CompletionListItem, index: number) => (
    <CompletionOption
      key={toKeyIdentity(item.id)}
      ref={isWindowed ? chunks.watchRow(index) : undefined}
      item={item}
      isActive={index === active}
      listId={listId}
      documentationId={index === active ? documentationId : undefined}
      position={isWindowed ? index + 1 : undefined}
      size={isWindowed ? items.length : undefined}
      renderItem={renderItem}
      latest={latest}
    />
  );
  /** The run's options, one flat list, so an option that moves to another chunk stays mounted. */
  const drawRun = (run: CompletionRun) => {
    const end = run.start + run.items.length;
    const drawn: ReactElement[] = [];
    for (let chunk = chunks.chunkOf(run.start); chunk <= chunks.chunkOf(end - 1); chunk += 1) {
      const rows = chunks.rows(chunk);
      const from = Math.max(rows.start, run.start);
      const shown = items.slice(from, Math.min(rows.end, end));
      if (chunks.isDrawn(chunk)) {
        drawn.push(...shown.map((item, at) => drawOption(item, from + at)));
      } else {
        const name = `window ${String(from)}`;
        drawn.push(
          <CompletionWindow key={name} ref={chunks.watchChunk(chunk, name)} items={shown} />,
        );
      }
    }
    return drawn;
  };
  return runs.flatMap((run) => {
    if (run.group === undefined) return drawRun(run);
    const headerId = `${listId}-group-${String(run.start)}`;
    return [
      <div key={headerId} {...hooks.slot('group')} role="group" aria-labelledby={headerId}>
        <div {...hooks.slot('group-header')} id={headerId} role="presentation">
          {run.group}
        </div>
        {drawRun(run)}
      </div>,
    ];
  });
}
