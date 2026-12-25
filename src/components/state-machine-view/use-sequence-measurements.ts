'use client';

import { useCallback, useLayoutEffect, useState } from 'react';
import { measureScale } from '../../utils/element-scale.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import type { SequenceMeasurements } from './sequence-layout.js';
import type { StateMachineModelProps, StateMachineSequenceOptions } from './state-machine-model.js';
import { hooks } from './state-machine-view-hooks.js';

type Sizes = SequenceMeasurements['labels'];

function equalSizes(a: Sizes, b: Sizes): boolean {
  return (
    a.size === b.size &&
    [...a].every(([key, size]) => {
      const other = b.get(key);
      return (
        other &&
        Math.abs(size.width - other.width) < 0.1 &&
        Math.abs(size.height - other.height) < 0.1
      );
    })
  );
}

const readPixels = (value: string | undefined) => Number.parseFloat(value ?? '') || 0;

function readStatePadding(element: HTMLElement) {
  const button = element.querySelector(`.${hooks.slotClass('state')}`);
  const style = button ? element.ownerDocument.defaultView?.getComputedStyle(button) : null;
  return {
    width: 32 + readPixels(style?.paddingLeft) + readPixels(style?.paddingRight),
    height:
      readPixels(style?.paddingTop) +
      readPixels(style?.paddingBottom) +
      readPixels(style?.borderTopWidth) +
      readPixels(style?.borderBottomWidth),
  };
}

function readSizes(root: HTMLElement, states: boolean): Sizes {
  const sizes = new Map<string, { width: number; height: number }>();
  // The drawing is laid out in the root's own pixels, whatever scale an ancestor draws it at.
  const scale = measureScale(root);
  const selector = hooks.slotClass(states ? 'state-position' : 'transition-label');
  for (const element of root.querySelectorAll<HTMLElement>(`.${selector}`)) {
    const key = element.getAttribute('data-key');
    const label = states
      ? element.querySelector<HTMLElement>(`.${hooks.slotClass('state-content')}`)
      : element;
    if (!key || !label) continue;
    const rect = label.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const padding = states ? readStatePadding(element) : { width: 0, height: 0 };
    sizes.set(key, {
      width: Math.max(rect.width / scale.x, label.scrollWidth) + padding.width,
      height: rect.height / scale.y + padding.height,
    });
  }
  return sizes;
}

/** What the measured content is drawn from: a change of any of them measures again. */
type MeasuredInputs = Pick<StateMachineModelProps, 'states' | 'transitions'> &
  Pick<StateMachineSequenceOptions, 'size' | 'density' | 'sequenceGeometry'>;

/**
 * Measures committed label content and its own viewport, including container-only resizes. It
 * measures after a commit that changed what is drawn, and when the observer sees a size change;
 * a render that changes neither forces no layout.
 */
export function useSequenceMeasurements(
  root: HTMLDivElement | null,
  { states, transitions, size, density, sequenceGeometry }: MeasuredInputs,
): SequenceMeasurements {
  const [measurements, setMeasurements] = useState<SequenceMeasurements>(() => ({
    viewportWidth: 0,
    states: new Map(),
    labels: new Map(),
  }));
  const measure = useCallback(() => {
    if (!root) return;
    const next = {
      viewportWidth: root.clientWidth,
      states: readSizes(root, true),
      labels: readSizes(root, false),
    };
    setMeasurements((previous) =>
      previous.viewportWidth === next.viewportWidth &&
      equalSizes(previous.states, next.states) &&
      equalSizes(previous.labels, next.labels)
        ? previous
        : next,
    );
  }, [root]);
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Intrinsic content sizes exist only after the DOM commits.
    measure();
  }, [measure, states, transitions, size, density, sequenceGeometry]);
  useResizeObserver(
    () =>
      root
        ? [
            root,
            ...root.querySelectorAll(
              `.${hooks.slotClass('state-content')}, .${hooks.slotClass('transition-label')}`,
            ),
          ]
        : [],
    measure,
  );
  return measurements;
}
