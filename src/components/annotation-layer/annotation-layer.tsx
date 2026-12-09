'use client';

import {
  type MouseEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { isElement } from '../../utils/is-element.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import {
  type Annotation,
  type AnnotationRect,
  findAnnotationAt,
  findTargets,
  getLayerFrame,
  isSameMeasurement,
  type MeasuredAnchor,
  measureTargets,
  toAnchorTop,
} from './anchor-geometry.js';
import { AnnotationContext } from './annotation-context.js';
import { annotationLayerHooks as hooks } from './annotation-hooks.js';
import { observeTargets } from './observe-targets.js';

export type { Annotation, AnnotationRect } from './anchor-geometry.js';
export type { AnnotationCardState, AnnotationMarginProps } from './annotation-margin.js';
export { AnnotationMargin } from './annotation-margin.js';
export type { AnnotationMarkerState } from './annotation-marker.js';
export type { CardCrowding } from './stack-cards.js';

export interface AnnotationLayerProps extends RefProps<HTMLDivElement>, BaseProps {
  /** The annotations, each anchored by rectangles or by an element inside the layer. */
  annotations: readonly Annotation[];
  /** The current annotation, controlled; `null` for none. */
  currentKey?: Key | null | undefined;
  /** The annotation current at first, uncontrolled. */
  defaultCurrentKey?: Key | null | undefined;
  /** Called with the annotation that becomes current. */
  onCurrentKeyChange?: ((id: Key | null) => void) | undefined;
  /** The annotated content, and usually an `AnnotationMargin` beside it. */
  children?: ReactNode;
  /** Measures the target elements again on demand, for layout changes the layer cannot see. */
  handleRef?: Ref<AnnotationLayerHandle> | undefined;
}

/** Measures an `AnnotationLayer`'s target elements again. */
export interface AnnotationLayerHandle {
  /**
   * Measures every target element now. The layer already does after its own renders, content
   * changes, resizes and scrolling inside it; call this after a change that moves a target with
   * none of those, such as a CSS transform or a web font loading.
   */
  remeasure: () => void;
}

/** The layer's own output, which never moves a target: its marks and its margin. */
function isOwnOutput(node: Node): boolean {
  const element = isElement(node) ? node : node.parentElement;
  const output = element?.closest(`.${hooks.slotClass('marks')}, .${hooks.slotClass('margin')}`);
  return output !== null && output !== undefined;
}

/**
 * The boxes of the layer's target elements, by annotation id, measured after each commit that
 * changes the annotations or the content, and again, at most once a frame, when content inside
 * the layer changes, resizes or scrolls. The layer's own state, such as the current annotation,
 * measures nothing.
 */
function useMeasuredTargets(
  layer: HTMLElement | null,
  annotations: readonly Annotation[],
  content: ReactNode,
) {
  const [measured, setMeasured] = useState<ReadonlyMap<Key, MeasuredAnchor>>(new Map());
  // The last measure, compared here: an equal state set from the commit's own layout effect can
  // still render the layer and commit once more.
  const shown = useRef(measured);
  const observation = useRef<ReturnType<typeof observeTargets> | null>(null);
  const latestRef = useLatest({ layer, annotations });
  const remeasure = useCallback(() => {
    const { layer, annotations } = latestRef.current;
    if (!layer) return;
    const next = measureTargets(layer, annotations);
    if (isSameMeasurement(shown.current, next)) return;
    shown.current = next;
    setMeasured(next);
  }, [latestRef]);
  useLayoutEffect(() => {
    if (!layer) return;
    const observer = observeTargets(layer, {
      measure: remeasure,
      getTargets: () => findTargets(layer, latestRef.current.annotations).values(),
      isOwnOutput,
    });
    observation.current = observer;
    return () => {
      observer.disconnect();
      observation.current = null;
    };
  }, [layer, latestRef, remeasure]);
  // The annotations can retarget without changing any element in the layer.
  useLayoutEffect(() => {
    remeasure();
    observation.current?.watchTargets();
  }, [remeasure, layer, annotations, content]);
  return { measured, remeasure };
}

const noRects: readonly AnnotationRect[] = [];

/**
 * Draws the anchors of annotations over its content as highlight marks: caller rectangles, or the
 * boxes of elements inside it, measured again when content inside it changes, resizes or scrolls.
 * Pressing a mark makes its annotation current; an `AnnotationMargin` inside lays out a card for
 * each annotation.
 */
export function AnnotationLayer({
  ref,
  annotations,
  currentKey,
  defaultCurrentKey = null,
  onCurrentKeyChange,
  children,
  handleRef,
  className,
  ...rest
}: AnnotationLayerProps) {
  const [current, setCurrent] = useControllableState(
    currentKey,
    defaultCurrentKey,
    onCurrentKeyChange,
  );
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
  const rootRefs = useMergedRefs(setLayer, ref);
  const { measured, remeasure } = useMeasuredTargets(layer, annotations, children);
  useImperativeHandle(handleRef, () => ({ remeasure }), [remeasure]);

  const anchors = useMemo(
    () =>
      annotations.map((annotation) => {
        if (annotation.rects) {
          return { annotation, rects: annotation.rects, top: toAnchorTop(annotation.rects) };
        }
        const anchor = measured.get(annotation.id);
        return { annotation, rects: anchor?.rects ?? noRects, top: anchor?.top ?? null };
      }),
    [annotations, measured],
  );
  const latestSetCurrent = useLatest(setCurrent);
  const setCurrentKey = useCallback(
    (key: Key | null) => latestSetCurrent.current(key),
    [latestSetCurrent],
  );
  const context = useMemo(
    () => ({ anchors, currentKey: current, setCurrentKey, layer }),
    [anchors, current, setCurrentKey, layer],
  );
  const onClick = (event: MouseEvent) => {
    if (!layer || !isElement(event.target) || event.target.closest(`.${hooks.slotClass('margin')}`))
      return;
    const point = getLayerFrame(layer).toLocalPoint(event.clientX, event.clientY);
    const hit = findAnnotationAt(anchors, point);
    if (hit !== null && hit !== current) setCurrent(hit);
  };

  return (
    <div
      {...rest}
      {...hooks.root({ className, props: rest })}
      ref={rootRefs}
      style={{ position: 'relative' }}
      onClick={onClick}
    >
      <AnnotationContext value={context}>{children}</AnnotationContext>
      <div
        {...hooks.slot('marks')}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        {anchors.flatMap(({ annotation, rects }) =>
          rects.map((rect, index) => (
            <div
              key={`${toKeyIdentity(annotation.id)}-${index}`}
              {...hooks.slot('mark', { current: annotation.id === current })}
              style={{
                position: 'absolute',
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
              }}
            />
          )),
        )}
      </div>
    </div>
  );
}
