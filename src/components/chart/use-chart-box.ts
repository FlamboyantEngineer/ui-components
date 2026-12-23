'use client';

import { type Ref, type RefCallback, useMemo, useState } from 'react';
import { useLocale } from '../../primitives/index.js';
import { findMaximum } from '../../utils/find-maximum.js';
import type { LinearScale } from '../../utils/linear-scale.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { useWidestTextWidth } from '../../utils/use-widest-text-width.js';
import { type ChartBox, type ChartMargin, resolvePlotBox } from './chart-layout.js';

interface ChartFrame {
  /** The drawing width: the frame's measured width, or 480 pixels before it is measured. */
  width: number;
  /** The frame element, once mounted. */
  element: HTMLDivElement | null;
  /** The ref to put on the frame, which also hands it to the caller's ref. */
  frameRef: RefCallback<HTMLDivElement>;
}

/** The drawing width before the frame is measured, in pixels. */
const defaultWidth = 480;
/** The width of a label character when no canvas can measure text, in pixels. */
const fallbackCharacterWidth = 7;
/** Room between the widest label and the plotted area: the tick mark and its gap. */
const labelRoom = 12;

/** The chart frame's element and width, which the drawing follows. */
export function useChartFrame(ref: Ref<HTMLDivElement> | undefined): ChartFrame {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const frameRef = useMemo(() => mergeRefs(ref, setElement), [ref]);
  const size = useElementSize(element);
  const width = size && size.width > 0 ? Math.floor(size.width) : defaultWidth;
  return { width, element, frameRef };
}

/**
 * The margin that fits the widest of `labels` beside an axis, measured in the frame's font, or
 * estimated from the longest label where text cannot be measured.
 */
export function useLabelMargin(element: Element | null, labels: readonly string[]): number {
  const target = useMemo(() => ({ current: element }), [element]);
  const measured = useWidestTextWidth(target, labels);
  const widest =
    measured ?? findMaximum(labels, (label) => label.length, 0) * fallbackCharacterWidth;
  return widest + labelRoom;
}

/** What a layout reads besides the chart's own input. */
interface LayoutFrame {
  margin: ChartMargin;
  locale: string;
}

/** How a chart is laid out in two passes, as one constant of its module. */
interface GeometrySteps<Input, Values, Geometry> {
  /** The margin but for its left side, which the widest left-axis label sets. */
  margin: Omit<ChartMargin, 'left'>;
  /** The value scale, first made without a left margin to read its labels. */
  createValues: (input: Input & LayoutFrame, plot: ChartBox) => Values;
  /** The left axis's labels. */
  readLabels: (values: Values, input: Input) => readonly string[];
  resolve: (input: Input & LayoutFrame, values: Values) => Geometry;
}

/** The labels of a value scale's ticks. */
export const readTickLabels = (values: LinearScale) => values.ticks().map((tick) => tick.label);

/**
 * A chart laid out with room on the left for its widest left-axis label. The value scale and the
 * layout are kept while every field of `input` is the same, so a render for anything else reuses
 * them.
 */
export function useMeasuredGeometry<
  Input extends { width: number; height: number },
  Values,
  Geometry,
>(element: Element | null, input: Input, steps: GeometrySteps<Input, Values, Geometry>): Geometry {
  const { locale } = useLocale();
  const kept = useShallowStable({ ...input, locale });
  const values = useMemo(() => {
    const margin = { ...steps.margin, left: 0 };
    return steps.createValues({ ...kept, margin }, resolvePlotBox(kept.width, kept.height, margin));
  }, [kept, steps]);
  const labels = useMemo(() => steps.readLabels(values, kept), [values, kept, steps]);
  const left = useLabelMargin(element, labels);
  return useMemo(
    () => steps.resolve({ ...kept, margin: { ...steps.margin, left } }, values),
    [kept, values, left, steps],
  );
}
