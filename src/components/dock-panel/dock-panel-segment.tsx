'use client';

import { type ReactNode, useId, useState } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { gitGraphStrings } from '../../core/strings/index.js';
import { clamp } from '../../utils/clamp.js';
import { HeaderSlotContext } from '../../utils/header-slot.js';
import { numberCodec } from '../../utils/json-codec.js';
import { readFiniteProp } from '../../utils/number-props.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import { ResizeHandle } from '../split-view/split-view.js';

export interface DockPanelSegmentProps extends BaseProps, RefProps<HTMLElement> {
  /** The segment's title, which names it and its separator. */
  label: string;
  /** The content, such as a `GitGraph`. */
  children?: ReactNode;
  /** The segment's height in pixels (controlled). */
  size?: number | undefined;
  /** The height at first when uncontrolled. Defaults to 240. */
  defaultSize?: number | undefined;
  /** Receives each height a drag or a key step previews. */
  onSizeChange?: ((size: number) => void) | undefined;
  /** Receives the height once a drag or a key step ends: the moment to save it. */
  onSizeChangeEnd?: ((size: number) => void) | undefined;
  /** The smallest height. Defaults to 120. */
  minSize?: number | undefined;
  /** The largest height. Defaults to 480. */
  maxSize?: number | undefined;
  /** Restores and saves the uncontrolled height under this key. */
  persistKey?: string | undefined;
}

const hooks = createHooks('dock-panel-segment', [
  'handle',
  'header',
  'title',
  'actions',
  'content',
]);

/** Arrow keys step 5 % of this many pixels (10), Shift+arrows 1 % (2). */
const keyboardExtent = 200;

/**
 * A titled segment at the foot of a `DockPanel`'s body, under its panes, which a separator on its
 * top edge resizes. It never collapses. A child may draw its controls in the header, after the title
 * (`GitGraph` puts its toolbar there). Its height is controlled or held by the segment, which
 * saves it under `persistKey`. Outside a dock panel it stacks the same way in any column.
 */
export function DockPanelSegment({
  label,
  children,
  size: sizeProp,
  defaultSize,
  onSizeChange,
  onSizeChangeEnd,
  minSize: minProp,
  maxSize: maxProp,
  persistKey,
  className,
  ref,
  ...rest
}: DockPanelSegmentProps) {
  const strings = useText(gitGraphStrings);
  const titleId = `${useId()}-title`;
  const minSize = readFiniteProp(minProp, 120, 'DockPanelSegment minSize');
  const maxSize = Math.max(minSize, readFiniteProp(maxProp, 480, 'DockPanelSegment maxSize'));
  const [committed, commit] = usePersistedValue({
    value:
      sizeProp === undefined ? undefined : readFiniteProp(sizeProp, 240, 'DockPanelSegment size'),
    defaultValue: readFiniteProp(defaultSize, 240, 'DockPanelSegment defaultSize'),
    persistKey,
    codec: numberCodec,
  });
  const [live, setLive] = useState<number | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const size = clamp(sizeProp === undefined ? (live ?? committed) : committed, minSize, maxSize);
  return (
    <section
      {...hooks.root({ className, props: rest })}
      ref={ref}
      aria-labelledby={titleId}
      style={{ height: size }}
    >
      <ResizeHandle
        className={hooks.slotClass('handle')}
        orientation="horizontal"
        sizedPane="after"
        value={size}
        minValue={minSize}
        maxValue={maxSize}
        extent={keyboardExtent}
        aria-label={strings.resizeSegment(label)}
        onChange={(next) => {
          if (sizeProp === undefined) setLive(next);
          onSizeChange?.(next);
        }}
        onChangeEnd={(next) => {
          setLive(null);
          commit(next);
          onSizeChangeEnd?.(next);
        }}
        onChangeCancel={() => setLive(null)}
      />
      <div {...hooks.slot('header')}>
        <span {...hooks.slot('title')} id={titleId}>
          {label}
        </span>
        <div {...hooks.slot('actions')} ref={setActions} />
      </div>
      <div {...hooks.slot('content')}>
        <HeaderSlotContext value={actions}>{children}</HeaderSlotContext>
      </div>
    </section>
  );
}
