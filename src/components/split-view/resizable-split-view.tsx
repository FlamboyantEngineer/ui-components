'use client';

import { Fragment, type KeyboardEvent, useImperativeHandle, useState } from 'react';
import type { ControlSize, Orientation } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { ResizeHandle } from './resize-handle.js';
import {
  applySplitSeparatorValue,
  isSplitPaneCollapsed,
  resolveFlexiblePane,
  resolveSplitPaneBasis,
  resolveSplitSeparator,
  type SplitViewPane,
} from './split-layout.js';
import type { ResizableSplitViewProps } from './split-view.js';
import { resolveSplitFrame, splitViewHooks as hooks } from './styling-hooks.js';
import { useSplitOrientation } from './use-split-orientation.js';
import { type SplitSizes, type SplitSizesOptions, useSplitSizes } from './use-split-sizes.js';

interface SeparatorHandleProps {
  /** The separator's position: between pane `index` and the next one. */
  index: number;
  panes: readonly SplitViewPane[];
  split: SplitSizes;
  /** Total width or height of the pixel panes. */
  fixed: number;
  /** The direction of the bar. */
  orientation: Orientation;
  /** Full length of the split in pixels; 0 until it is measured. */
  length: number;
  /** The split's inner length along its axis, read when a drag starts. */
  getLength: () => number;
  label: string;
  controls: string;
  size: ControlSize | undefined;
  onResizingChange: (isResizing: boolean) => void;
}

type SizeProps = Omit<SplitSizesOptions, 'panes'>;

/** The names the first two panes publish in `data-pane`. */
const paneNames = ['first', 'second'] as const;

/** The pixels pixel panes take; percent sizes are shares of what they leave. */
function sumPixelSizes(panes: readonly SplitViewPane[], sizes: readonly number[]): number {
  return panes.reduce(
    (sum, pane, index) => (pane.unit === 'pixel' ? sum + (sizes[index] ?? 0) : sum),
    0,
  );
}

/** Separates the props that drive the pane sizes from those the root element takes. */
function splitSizeProps<P extends SizeProps>({
  sizes,
  defaultSizes,
  persistKey,
  onSizesChange,
  onSizesChangeEnd,
  onSizesChangeCancel,
  onCollapse,
  onExpand,
  ...rest
}: P): [SizeProps, Omit<P, keyof SizeProps>] {
  const changes = { onSizesChange, onSizesChangeEnd, onSizesChangeCancel };
  const state = { sizes, defaultSizes, persistKey, onCollapse, onExpand };
  return [{ ...state, ...changes }, rest];
}

/**
 * The separator between two panes: its value sizes a pixel pane beside it, else the pane before it,
 * and Enter collapses or opens a collapsible pane beside it.
 */
function SeparatorHandle({
  index,
  panes,
  split,
  fixed,
  length,
  getLength,
  ...handle
}: SeparatorHandleProps) {
  // Until the split is measured, pixel panes grow up to their largest size.
  const available = length > 0 ? Math.max(0, length - fixed) : Number.POSITIVE_INFINITY;
  const separator = resolveSplitSeparator(panes, split.current, { index, available });
  const toggled = [separator.sized, separator.partner].find((pane) => panes[pane]?.isCollapsible);
  const apply = (value: number) =>
    applySplitSeparatorValue(panes, split.current, { index, available, value });
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !isFreeEditKey(event.nativeEvent) || toggled === undefined) return;
    event.preventDefault();
    const pane = panes[toggled];
    // A held Enter would close and open the pane again and again.
    if (!pane || event.repeat) return;
    if (isSplitPaneCollapsed(pane, split.current[toggled] ?? 0)) split.expand(pane.id);
    else split.collapse(pane.id);
  };
  return (
    <ResizeHandle
      orientation={handle.orientation}
      value={separator.value}
      minValue={separator.min}
      maxValue={separator.max}
      extent={separator.pixel && length > 0 ? length : 100}
      sizedPane={separator.sizedPane}
      getUnitsPerPixel={() => {
        if (separator.pixel) return 1;
        const flexible = getLength() - fixed;
        return flexible > 0 ? 100 / flexible : 0;
      }}
      aria-label={handle.label}
      aria-controls={handle.controls}
      size={handle.size}
      onResizingChange={handle.onResizingChange}
      resetKey={split.owner}
      onChange={(value) => split.update(apply(value), 'change')}
      onChangeEnd={(value) => split.update(apply(value), 'end')}
      onChangeCancel={split.cancel}
      onKeyDown={onKeyDown}
    />
  );
}

/** The name of the separator at `index`, from the caller's text or function, else `fallback`. */
function toSeparatorLabel(
  label: ResizableSplitViewProps['separatorLabel'],
  index: number,
  fallback: string,
) {
  return typeof label === 'function' ? label(index) : (label ?? fallback);
}

/** A split of two or more panes with a window splitter between each pair. */
export function ResizableSplitView({
  children,
  className,
  orientation: fallback,
  getOrientation,
  panes,
  separatorLabel,
  size,
  handleRef,
  grow,
  fill,
  clip,
  isBordered = true,
  ref,
  ...props
}: ResizableSplitViewProps) {
  const strings = useText(commonStrings, contentStrings);
  const [sizeOptions, rest] = splitSizeProps(props);
  const { rootRef, setRoot, orientation } = useSplitOrientation({
    ref,
    orientation: fallback,
    getOrientation,
  });
  const split = useSplitSizes({ panes, ...sizeOptions }, getOrientation ? orientation : undefined);
  const [isResizing, setResizing] = useState(false);
  const horizontal = orientation === 'horizontal';
  const enabled = panes.some((pane) => pane.unit === 'pixel');
  // Pixel bounds need the split's inner length.
  const measured = useElementSize(rootRef, { box: 'client', enabled });
  const length = (horizontal ? measured?.width : measured?.height) ?? 0;
  const fixed = sumPixelSizes(panes, split.current);
  useImperativeHandle(handleRef, () => ({
    collapse: split.collapse,
    expand: split.expand,
    resize: (next) => split.update(next, 'set'),
  }));
  const ids = panes.map((pane) => pane.id);
  const flexible = resolveFlexiblePane(panes);
  const frame = resolveSplitFrame({ grow, fill, clip, isBordered });
  const data = { orientation, resizable: true, resizing: isResizing, ...frame };
  const getLength = () =>
    (horizontal ? rootRef.current?.clientWidth : rootRef.current?.clientHeight) ?? 0;
  const labelOf = (index: number) => toSeparatorLabel(separatorLabel, index, strings.resize);

  return (
    <div {...rest} ref={setRoot} {...hooks.root({ className, data })}>
      {panes.map((pane, index) => (
        <Fragment key={ids[index]}>
          {index > 0 ? (
            <SeparatorHandle
              index={index - 1}
              panes={panes}
              split={split}
              fixed={fixed}
              orientation={horizontal ? 'vertical' : 'horizontal'}
              length={length}
              getLength={getLength}
              label={labelOf(index - 1)}
              controls={`${ids[index - 1]} ${ids[index]}`}
              size={size}
              onResizingChange={setResizing}
            />
          ) : null}
          <div
            {...hooks.slot('pane', {
              pane: paneNames[index],
              flexible: index === flexible,
              collapsed: isSplitPaneCollapsed(pane, split.current[index] ?? 0),
            })}
            inert={isSplitPaneCollapsed(pane, split.current[index] ?? 0) && !split.current[index]}
            id={ids[index]}
            style={{ flexBasis: resolveSplitPaneBasis(panes, split.current, index) }}
          >
            {children[index]}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
