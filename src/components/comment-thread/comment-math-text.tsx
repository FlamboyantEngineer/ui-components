'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { MathRenderer } from '../../core/math-renderer.js';
import { useScrollOverflow } from '../../utils/use-scroll-overflow.js';
import { renderMathMarkup } from '../math-preview/math-markup.js';
import { mathPreviewHooks } from '../math-preview/math-preview-hooks.js';
import { commentTextHooks as hooks } from './comment-text-hooks.js';
import type { CommentMathAtom } from './comment-text-tokens.js';

/** What a math span typeset as, for the source and renderer that asked. */
interface Typeset {
  key: string;
  renderer: MathRenderer;
  math: ReactNode;
  message: string | null;
}

/**
 * The source typeset by `renderer` through the Math Preview's MathML allow-list. An answer for an
 * older source or renderer, or one after unmounting, is dropped.
 */
function useTypeset(atom: CommentMathAtom, renderer: MathRenderer) {
  const key = `${atom.display ? 'display' : 'inline'}\n${atom.source}`;
  const [typeset, setTypeset] = useState<Typeset | null>(null);
  useEffect(() => {
    let isCurrent = true;
    const settle = (math: ReactNode, message: string | null) => {
      if (isCurrent) setTypeset({ key, renderer, math, message });
    };
    Promise.resolve()
      .then(() => renderer(atom.source, { displayMode: atom.display }))
      .then(
        (answer) =>
          answer.ok ? settle(renderMathMarkup(answer.mathml), null) : settle(null, answer.message),
        // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
        (error: unknown) => settle(null, error instanceof Error ? error.message : String(error)),
      );
    return () => {
      isCurrent = false;
    };
  }, [key, renderer, atom.source, atom.display]);
  return typeset?.key === key && typeset.renderer === renderer ? typeset : null;
}

/** The math's source as written, with its dollars. */
function MathSource({ atom }: { atom: CommentMathAtom }) {
  return (
    <span {...hooks.slot('math-source')} dir="ltr">
      {atom.raw}
    </span>
  );
}

/** Typeset math. Math wider than the comment scrolls inside it, and then takes keyboard focus. */
function MathBox({ display, children }: { display: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const isOverflowing = useScrollOverflow(ref);
  return (
    <span {...mathPreviewHooks.root({ data: { display, status: 'ready' } })}>
      <span
        ref={ref}
        {...mathPreviewHooks.slot('math', { overflowing: isOverflowing })}
        tabIndex={isOverflowing ? 0 : undefined}
      >
        {children}
      </span>
    </span>
  );
}

function TypesetMath({ atom, renderer }: { atom: CommentMathAtom; renderer: MathRenderer }) {
  const display = atom.display ? 'display' : 'inline';
  const typeset = useTypeset(atom, renderer);
  const status = typeset === null ? 'pending' : typeset.message === null ? 'ready' : 'invalid';
  return (
    <span {...hooks.slot('math', { display, status })} title={typeset?.message ?? undefined}>
      {status === 'ready' && typeset?.math ? (
        <MathBox display={display}>{typeset.math}</MathBox>
      ) : (
        <MathSource atom={atom} />
      )}
    </span>
  );
}

/**
 * Math in a comment (UIC-COMMENT-THREAD-3.7). Until it typesets, when it does not, and without a
 * renderer, the reader sees the source as written, so a comment never shows an error box.
 */
export function CommentMath({
  atom,
  renderer,
}: {
  atom: CommentMathAtom;
  renderer: MathRenderer | undefined;
}) {
  if (renderer) return <TypesetMath atom={atom} renderer={renderer} />;
  return (
    <span {...hooks.slot('math', { display: atom.display ? 'display' : 'inline' })}>
      <MathSource atom={atom} />
    </span>
  );
}
