'use client';

import { type ReactNode, useEffect, useState } from 'react';
import type { MathRenderer } from '../../core/math-renderer.js';
import { useMathRenderer } from '../../core/provider.js';
import { useGeneration } from '../../utils/use-generation.js';
import { useLatest } from '../../utils/use-latest.js';
import { renderMathMarkup } from './math-markup.js';

/** Inline math sits in a line of text; display math stands on its own line. */
export type MathDisplay = 'inline' | 'display';

export type { MathRender, MathRenderer, MathRenderOptions } from '../../core/math-renderer.js';

/** Where a preview stands: nothing to show, typesetting, typeset, or refused. */
export type MathPreviewStatus = 'empty' | 'pending' | 'ready' | 'invalid';

/** A renderer's answer: the math it typeset, or why it refused the source. */
interface TypesetAnswer {
  math: ReactNode;
  message: string | null;
}

interface Typeset extends TypesetAnswer {
  /** The typesetting request that produced this answer. */
  generation: number;
}

/** What a preview shows: its status, the math, why it failed, and whether the math is older. */
export interface MathPreviewState {
  status: MathPreviewStatus;
  /** The typeset math: the current source's, or while pending the last one typeset. */
  math: ReactNode;
  /** Why the current source does not typeset, as the renderer says. */
  message: string | null;
  /** The math shown is for older source, while the current source typesets. */
  isStale: boolean;
  /** The source is longer than the preview typesets. */
  isTooLong: boolean;
}

/**
 * The renderer when it is the provider's, else `null`. The provider's is a service compared by its
 * identity, so another one typesets the math on screen again; a component's own may be written
 * inline, new with each render, so its identity says nothing (UIC-PROVIDER-9.1).
 */
export function useProviderRenderer(renderer: MathRenderer): MathRenderer | null {
  return useMathRenderer() === renderer ? renderer : null;
}

/**
 * Asks `renderer` for the math and passes its markup through the allow-list. A renderer that throws
 * or rejects refuses the source with its reason, so the promise never rejects for it.
 */
export function typesetMath(
  renderer: MathRenderer,
  source: string,
  displayMode: boolean,
): Promise<TypesetAnswer> {
  return Promise.resolve()
    .then(() => renderer(source, { displayMode }))
    .then(
      (answer) =>
        answer.ok
          ? { math: renderMathMarkup(answer.mathml), message: null }
          : { math: null, message: answer.message },
      // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
      (error: unknown) => ({
        math: null,
        message: error instanceof Error ? error.message : String(error),
      }),
    );
}

/**
 * The preview of `source`: typeset by `renderer`, latest source wins. While a newer source is
 * typesetting, or the same source with another renderer of the provider, the last typeset math stays
 * shown and marked stale, and an answer for an older request, or one after unmounting, is dropped.
 */
export function useMathRender(options: {
  source: string;
  display: MathDisplay;
  renderer: MathRenderer;
  maxLength: number;
}) {
  const { source, display, maxLength } = options;
  const rendererRef = useLatest(options.renderer);
  const isEmpty = source.trim() === '';
  const isTooLong = source.length > maxLength;
  const sourceCount = useGeneration(isTooLong || isEmpty ? null : `${display}\n${source}`);
  // Both counts only grow, so their sum is new for another source and for another renderer.
  const generation = sourceCount + useGeneration(useProviderRenderer(options.renderer));
  const [typeset, setTypeset] = useState<Typeset | null>(null);
  useEffect(() => {
    if (isEmpty || isTooLong) return undefined;
    let isCurrent = true;
    void typesetMath(rendererRef.current, source, display === 'display').then((answer) => {
      if (isCurrent) setTypeset({ generation, ...answer });
    });
    return () => {
      isCurrent = false;
    };
  }, [generation, source, display, isEmpty, isTooLong, rendererRef]);
  return readPreview({ typeset, generation, isEmpty, isTooLong });
}

/** What the preview shows for the latest typeset answer and the current source. */
function readPreview(options: {
  typeset: Typeset | null;
  generation: number;
  isEmpty: boolean;
  isTooLong: boolean;
}): MathPreviewState {
  const { typeset, generation } = options;
  const base = { math: null, message: null, isStale: false, isTooLong: false };
  if (options.isEmpty) return { ...base, status: 'empty' };
  if (options.isTooLong) return { ...base, status: 'invalid', isTooLong: true };
  const isCurrent = typeset?.generation === generation;
  if (isCurrent && typeset.message !== null) {
    return { ...base, status: 'invalid', message: typeset.message };
  }
  const shown = typeset && typeset.message === null ? typeset.math : null;
  return {
    ...base,
    status: isCurrent ? 'ready' : 'pending',
    math: shown,
    isStale: !isCurrent && shown !== null,
  };
}
