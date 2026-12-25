'use client';

// The cards presentation of an annotation margin: one card per annotation, which takes focus
// (specs/ANNOTATION-LAYER.md, UIC-ANNOTATION-LAYER-2.1).

import { type KeyboardEvent, memo, type ReactNode, type Ref } from 'react';
import type { Annotation } from './anchor-geometry.js';
import { annotationLayerHooks as hooks } from './annotation-hooks.js';
import type { AnnotationCardState } from './annotation-margin.js';
import type { EntryPlace } from './annotation-marker.js';
import { useEntryActivation } from './margin-focus.js';

interface AnnotationCardEntryProps {
  annotation: Annotation;
  /** Its place among the margin's annotations, from 0. */
  index: number;
  isCurrent: boolean;
  isOrphaned: boolean;
  isTabStop: boolean;
  /** Its top in the margin, and its inline-start edge when the caller gives one. */
  top: number;
  inset: number | undefined;
  cardRef: Ref<HTMLDivElement>;
  renderCard: (annotation: Annotation, state: AnnotationCardState) => ReactNode;
  onActivate: (annotation: Annotation) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>, index: number) => void;
}

/**
 * One annotation's card in the cards presentation, itself the list item that takes focus. It draws
 * again only when one of its props changes, so a margin drawn again with the same annotations,
 * places and `renderCard` draws no card.
 */
export const AnnotationCardEntry = /* @__PURE__ */ memo(function AnnotationCardEntry({
  annotation,
  index,
  isCurrent,
  isOrphaned,
  isTabStop,
  top,
  inset,
  cardRef,
  renderCard,
  onActivate,
  onKeyDown,
}: AnnotationCardEntryProps) {
  const activation = useEntryActivation(() => onActivate(annotation));
  const style: EntryPlace =
    inset === undefined
      ? { position: 'absolute', top }
      : { position: 'absolute', top, insetInlineStart: inset };
  return (
    <div
      ref={cardRef}
      role="listitem"
      tabIndex={isTabStop ? 0 : -1}
      {...hooks.slot('card', { current: isCurrent, orphaned: isOrphaned })}
      style={style}
      {...activation}
      onKeyDown={(event) => onKeyDown(event, index)}
    >
      {renderCard(annotation, { isCurrent, isOrphaned })}
    </div>
  );
});
