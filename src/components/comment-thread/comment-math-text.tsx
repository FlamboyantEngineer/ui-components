'use client';

import type { MathRenderer } from '../../core/math-renderer.js';
import { MathTextBox, useMathText } from '../math-preview/math-preview.js';
import { commentTextHooks as hooks } from './comment-text-hooks.js';
import type { CommentMathAtom } from './comment-text-tokens.js';

/** The math's source as written, with its dollars. */
function MathSource({ atom }: { atom: CommentMathAtom }) {
  return (
    <span {...hooks.slot('math-source')} dir="ltr">
      {atom.raw}
    </span>
  );
}

function TypesetMath({ atom, renderer }: { atom: CommentMathAtom; renderer: MathRenderer }) {
  const display = atom.display ? 'display' : 'inline';
  const { status, math, message } = useMathText(atom, renderer);
  return (
    <span {...hooks.slot('math', { display, status })} title={message ?? undefined}>
      {status === 'ready' ? (
        <MathTextBox display={display}>{math}</MathTextBox>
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
