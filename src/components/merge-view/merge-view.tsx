'use client';

import { useId, useMemo, useState } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { analysisStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { getElementByIdWithin } from '../../utils/owner-window.js';
import { requireDefined } from '../../utils/require-defined.js';
import { measureInScroller } from '../../utils/scroll-geometry.js';
import type { ScrollAnchor } from '../../utils/scroll-offset-map.js';
import { useChunkWindow } from '../../utils/use-chunk-window.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useSyncedScroll } from '../../utils/use-synced-scroll.js';
import { ChangeNavigation } from '../text-diff/text-diff.js';
import type { MergeBlock, MergeConflictResolution, MergeSide } from './merge-blocks.js';
import type { MergeViewResult } from './merge-result.js';
import { mergeViewHooks as hooks } from './merge-view-hooks.js';
import { getConflictId, type MergeLabels, MergeResultPane } from './merge-view-result.js';
import { MergeSidePane } from './merge-view-sides.js';
import { useMergeState } from './use-merge-state.js';

export type { MergeConflictResolution } from './merge-blocks.js';
export type { MergeViewResult } from './merge-result.js';

export interface MergeViewProps extends BaseProps, AriaLabellingProps, RefProps<HTMLDivElement> {
  /** The common ancestor both sides changed. */
  base: string;
  /** Our side's text. */
  ours: string;
  /** Their side's text. */
  theirs: string;
  /** Our side's title, also on its take action. Defaults to the provider's `mergeViewOurs`. */
  oursLabel?: string | undefined;
  /** The base's title. Defaults to the provider's `mergeViewBase`. */
  baseLabel?: string | undefined;
  /** Their side's title. Defaults to the provider's `mergeViewTheirs`. */
  theirsLabel?: string | undefined;
  /** Draws the base between the two sides. Defaults to true. */
  showBase?: boolean | undefined;
  /** Each conflict's resolution in order, controlled; a missing one is unresolved. */
  resolutions?: readonly MergeConflictResolution[] | undefined;
  /** The resolutions the view starts with when it holds them itself (until a text changes). */
  defaultResolutions?: readonly MergeConflictResolution[] | undefined;
  /** Called with every conflict's resolution after each take action or edit of a result. */
  onResolutionsChange?: ((resolutions: MergeConflictResolution[]) => void) | undefined;
  /** Called with the result after each take action or edit of a conflict's result. */
  onChange?: ((result: MergeViewResult) => void) | undefined;
}

const sideOrder: readonly MergeSide[] = ['ours', 'base', 'theirs'];

type PaneRefs = [HTMLElement | null, HTMLElement | null, HTMLElement | null, HTMLElement | null];

/** Each chunk's first row or block, in order, as anchors the other panes align to. */
function readChunkAnchors(container: HTMLElement): ScrollAnchor[] {
  const chunks = container.querySelectorAll(
    `.${hooks.slotClass('chunk')}, .${hooks.slotClass('block')}`,
  );
  return Array.from(chunks, (chunk, index) => ({
    key: index,
    offset: measureInScroller(chunk, container).top,
  }));
}

/** The panes' scrolling viewports, which scroll together through their chunks. */
function usePanes(): (index: number) => (element: HTMLElement | null) => void {
  const [panes, setPanes] = useState<PaneRefs>([null, null, null, null]);
  const setters = useMemo(
    () =>
      [0, 1, 2, 3].map(
        (index) => (element: HTMLElement | null) =>
          setPanes((previous) => {
            if (previous[index] === element) return previous;
            const next = [...previous] as PaneRefs;
            next[index] = element;
            return next;
          }),
      ),
    [],
  );
  useSyncedScroll(panes, { getAnchors: readChunkAnchors });
  return (index) => requireDefined(setters[index]);
}

function MergeViewHeader(props: {
  unresolved: number;
  total: number;
  current: number | null;
  onMove: (conflict: number) => void;
}) {
  const { unresolved, total, current, onMove } = props;
  const strings = useText(analysisStrings, commonStrings, contentStrings);
  const previous = current === null ? -1 : current - 1;
  const next = current === null ? 0 : current + 1;
  return (
    <div {...hooks.slot('header')}>
      <span role="status" {...hooks.slot('status')}>
        {strings.mergeViewConflictCount(unresolved, total)}
      </span>
      <ChangeNavigation
        hooks={hooks}
        previous={{
          label: strings.mergeViewPreviousConflict,
          isDisabled: previous < 0,
          onPress: () => onMove(previous),
        }}
        next={{
          label: strings.mergeViewNextConflict,
          isDisabled: next >= total,
          onPress: () => onMove(next),
        }}
      />
    </div>
  );
}

/** Each pane's title, the provider's where a label is not given; the same object while they hold. */
function useMergeLabels(
  oursLabel: string | undefined,
  baseLabel: string | undefined,
  theirsLabel: string | undefined,
): MergeLabels {
  const strings = useText(analysisStrings, commonStrings, contentStrings);
  const ours = oursLabel ?? strings.mergeViewOurs;
  const base = baseLabel ?? strings.mergeViewBase;
  const theirs = theirsLabel ?? strings.mergeViewTheirs;
  return useMemo(() => ({ ours, base, theirs }), [ours, base, theirs]);
}

/** The row each block starts at, counted over every block. */
function readOffsets(blocks: readonly MergeBlock[]) {
  const offsets: number[] = [];
  let row = 0;
  for (const block of blocks) {
    offsets.push(row);
    row += block.rows;
  }
  return { offsets, total: row };
}

/**
 * The blocks' first rows and the input panes' chunk window, which draws a chunk at a time past 100
 * rows and always the current conflict's (UIC-MERGE-VIEW-1.4).
 */
function useMergeRows(blocks: readonly MergeBlock[], current: number | null) {
  const { offsets, total } = useMemo(() => readOffsets(blocks), [blocks]);
  const currentIndex =
    current === null ? -1 : blocks.findIndex((block) => block.conflict === current);
  const window = useChunkWindow({
    rows: total,
    pinned: currentIndex < 0 ? [] : [offsets[currentIndex] ?? 0],
  });
  return useMemo(() => ({ offsets, window }), [offsets, window]);
}

/**
 * The three-way merge of two texts that changed a common base: our side, the base and their side
 * level with each other, and a result pane where clean changes are merged and each conflict offers
 * take actions and an editable result. A header counts the unresolved conflicts and moves between
 * them; the panes scroll together.
 */
export function MergeView({
  base,
  ours,
  theirs,
  oursLabel,
  baseLabel,
  theirsLabel,
  showBase = true,
  resolutions,
  defaultResolutions,
  onResolutionsChange,
  onChange,
  className,
  ref,
  ...rest
}: MergeViewProps) {
  const strings = useText(analysisStrings, commonStrings, contentStrings);
  const baseId = useId();
  const [rootRef, setRootRef] = useForwardedRef(ref);
  const paneRef = usePanes();
  const labels = useMergeLabels(oursLabel, baseLabel, theirsLabel);
  const merge = useMergeState({
    base,
    ours,
    theirs,
    markers: labels,
    resolutions,
    defaultResolutions,
    onResolutionsChange,
    onChange,
  });
  const { blocks, current } = merge;
  const rows = useMergeRows(blocks, current);
  const moveTo = (conflict: number) => {
    merge.setCurrent(conflict);
    getElementByIdWithin(rootRef.current, getConflictId(baseId, conflict))
      ?.querySelector('textarea')
      ?.focus();
  };
  const sides = showBase ? sideOrder : sideOrder.filter((side) => side !== 'base');

  return (
    <div
      {...rest}
      {...hooks.root({ className, props: rest, data: { showBase } })}
      ref={setRootRef}
      role="group"
    >
      <MergeViewHeader
        unresolved={merge.unresolved}
        total={merge.states.length}
        current={current}
        onMove={moveTo}
      />
      <div {...hooks.slot('sides')}>
        {sides.map((side) => (
          <MergeSidePane
            key={side}
            side={side}
            label={labels[side]}
            blocks={blocks}
            rows={rows}
            current={current}
            paneRef={paneRef(sideOrder.indexOf(side))}
          />
        ))}
      </div>
      <MergeResultPane
        label={strings.mergeViewResult}
        blocks={blocks}
        generation={merge.generation}
        states={merge.states}
        labels={labels}
        current={current}
        baseId={baseId}
        paneRef={paneRef(3)}
        onResolve={merge.resolve}
      />
    </div>
  );
}
