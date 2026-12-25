'use client';

import {
  useEditorEffect,
  useEditorEventCallback,
  useEditorState,
} from '@handlewithcare/react-prosemirror';
import type { Node as DocNode } from 'prosemirror-model';
import type { EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { type FocusEvent, type RefObject, useEffect, useState } from 'react';
import { isElement, isHTMLElement, isNode } from '../../utils/is-element.js';
import { observeSizes } from '../../utils/observe-changes.js';
import { findBlockAtY } from './block-at-pointer.js';
import { findTopBlocks } from './block-commands.js';
import { useRichTextEditorContext } from './rich-text-context.js';
import { useEditorFocus } from './use-editor-focus.js';

/** The block a handle serves and where it sits, with the handle's own focus state. */
interface BlockTarget {
  /** The block's position in the document. */
  pos: number;
  /** The block's top edge in the surface, in pixels. */
  top: number;
  onFocus: () => void;
  onBlur: (event: FocusEvent) => void;
}

interface Hovered {
  pos: number;
  doc: DocNode;
}

interface BlockTopOptions {
  pos: number | null;
  state: EditorState;
  surfaceRef: RefObject<HTMLElement | null>;
  onMeasure: (top: number | null) => void;
}

/**
 * Measures the top of the block at `pos` in the surface: after each change of either, and whenever
 * the document takes another size, as when a narrower window or a late image or font moves its lines.
 */
function useBlockTop({ pos, state, surfaceRef, onMeasure }: BlockTopOptions) {
  const readTop = (view: EditorView) => {
    const dom = pos === null ? null : view.nodeDOM(pos);
    const surface = surfaceRef.current;
    if (!isHTMLElement(dom) || !surface) return null;
    const offset = dom.getBoundingClientRect().top - surface.getBoundingClientRect().top;
    return offset + surface.scrollTop;
  };
  const measure = useEditorEventCallback((view) => onMeasure(readTop(view)));
  useEditorEffect((view) => onMeasure(readTop(view)), [pos, state]);
  const isPlaced = pos !== null;
  useEditorEffect(
    (view) => (isPlaced ? observeSizes([view.dom], () => measure()) : undefined),
    [isPlaced, measure],
  );
}

/**
 * The block level with the pointer, over its text or in the surface's gutter beside it, or else the block holding the selection while the document or the
 * handle has focus (or `isHeld`, as while the handle's menu is open or its block is dragged),
 * placed against the surface.
 */
export function useBlockTarget(isHeld: boolean): BlockTarget | null {
  const { surfaceRef } = useRichTextEditorContext('BlockHandle');
  const state = useEditorState();
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const hasEditorFocus = useEditorFocus(
    (target) => isElement(target) && surfaceRef.current?.contains(target) === true,
  );
  const [hasOwnFocus, setOwnFocus] = useState(false);
  const [top, setTop] = useState<number | null>(null);
  const isFocused = hasEditorFocus || hasOwnFocus || isHeld;
  const hoveredPos = hovered?.doc === state.doc && !isHeld ? hovered.pos : null;
  const pos = hoveredPos ?? (isFocused ? (findTopBlocks(state)?.from ?? null) : null);

  // Over the document or the surface's own gutter the pointer picks a block; over the handle
  // itself, or other chrome, the target stays.
  const hoverAt = useEditorEventCallback((view, y: number, over: EventTarget | null) => {
    const surface = surfaceRef.current;
    if (over !== surface && !(isNode(over) && view.dom.contains(over))) return;
    const block = findBlockAtY(view, y);
    const { doc } = view.state;
    setHovered((current) => {
      if (block === null) return null;
      return current?.pos === block && current.doc === doc ? current : { pos: block, doc };
    });
  });
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    // The pointer's last place over the surface, to retarget as the surface scrolls under it.
    let last: { y: number; over: EventTarget | null } | null = null;
    const move = (event: PointerEvent) => {
      last = { y: event.clientY, over: event.target };
      if (!isHeld) hoverAt(last.y, last.over);
    };
    const scroll = () => {
      if (last && !isHeld) hoverAt(last.y, last.over);
    };
    const leave = () => ((last = null), setHovered(null));
    surface.addEventListener('pointermove', move);
    surface.addEventListener('scroll', scroll);
    surface.addEventListener('pointerleave', leave);
    return () => {
      surface.removeEventListener('pointermove', move);
      surface.removeEventListener('scroll', scroll);
      surface.removeEventListener('pointerleave', leave);
    };
  }, [surfaceRef, isHeld, hoverAt]);
  useBlockTop({ pos, state, surfaceRef, onMeasure: setTop });

  if (pos === null || top === null) return null;
  return {
    pos,
    top,
    onFocus: () => setOwnFocus(true),
    onBlur: (event) => {
      const related = event.relatedTarget;
      if (!(isNode(related) && event.currentTarget.contains(related))) setOwnFocus(false);
    },
  };
}
