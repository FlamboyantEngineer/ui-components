'use client';

import {
  Fragment,
  type KeyboardEvent,
  type RefObject,
  useImperativeHandle,
  useLayoutEffect,
  useState,
} from 'react';
import type { ControlSize, Orientation } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { resolveContainment } from '../layout/layout.js';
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
import { splitViewHooks as hooks } from './styling-hooks.js';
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
  /** Full length of the split in pixels, once measured. */
  length: ReturnType<typeof useSplitLength>;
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
  const bound = length.measured || length.fallback;
  const available = bound > 0 ? Math.max(0, bound - fixed) : Number.POSITIVE_INFINITY;
  const separator = resolveSplitSeparator(panes, split.current, { index, available });
  const toggled = [separator.sized, separator.partner].find((pane) => panes[pane]?.isCollapsible);
  const apply = (value: number) =>
    applySplitSeparatorValue(panes, split.current, { index, available, value });
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || toggled === undefined) return;
    event.preventDefault();
    const pane = panes[toggled];
    if (!pane) return;
    if (isSplitPaneCollapsed(pane, split.current[toggled] ?? 0)) split.expand(pane.id);
    else split.collapse(pane.id);
  };
  return (
    <ResizeHandle
      orientation={handle.orientation}
      value={separator.value}
      minValue={separator.min}
      maxValue={separator.max}
      extent={separator.pixel && length.measured > 0 ? length.measured : 100}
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

/**
 * Pixel bounds need the split's inner length. Without an observer, measure on mount, when a
 * separator receives focus (the frame may have been hidden) and when the window resizes.
 */
function useSplitLength(
  ref: RefObject<HTMLDivElement | null>,
  horizontal: boolean,
  enabled: boolean,
) {
  const measured = useElementSize(ref, { box: 'client', enabled });
  const [fallback, setFallback] = useState(0);
  useLayoutEffect(() => {
    const root = ref.current;
    const view = root?.ownerDocument.defaultView;
    if (!enabled || !root || !view || typeof view.ResizeObserver === 'function') return undefined;
    const read = () => setFallback(horizontal ? root.clientWidth : root.clientHeight);
    read();
    root.addEventListener('focusin', read);
    view.addEventListener('resize', read);
    return () => {
      root.removeEventListener('focusin', read);
      view.removeEventListener('resize', read);
    };
  }, [ref, horizontal, enabled]);
  return { measured: (horizontal ? measured?.width : measured?.height) ?? 0, fallback };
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
  const length = useSplitLength(rootRef, horizontal, enabled);
  const fixed = sumPixelSizes(panes, split.current);
  useImperativeHandle(handleRef, () => ({
    collapse: split.collapse,
    expand: split.expand,
    resize: (next) => split.update(next, 'set'),
  }));
  const ids = panes.map((pane) => pane.id);
  const flexible = resolveFlexiblePane(panes);
  const containment = resolveContainment({ grow, fill, clip }, { fill: true, clip: true });
  const data = { orientation, resizable: true, resizing: isResizing, ...containment };
  const getLength = () =>
    (horizontal ? rootRef.current?.clientWidth : rootRef.current?.clientHeight) ?? 0;
  const labelOf = (index: number) =>
    typeof separatorLabel === 'function'
      ? separatorLabel(index)
      : (separatorLabel ?? strings.resize);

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
