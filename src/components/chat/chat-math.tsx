'use client';

import type { MathRenderer } from '../../core/math-renderer.js';
import { MathTextBox, useMathText } from '../math-preview/math-preview.js';
import { chatPartsHooks as hooks } from './chat-parts-hooks.js';
import type { ChatMathAtom } from './chat-text-math.js';

/** The math's source as written, with its dollars. */
function MathSource({ atom }: { atom: ChatMathAtom }) {
  return (
    <span {...hooks.slot('math-source')} dir="ltr">
      {atom.raw}
    </span>
  );
}

function TypesetMath({ atom, renderer }: { atom: ChatMathAtom; renderer: MathRenderer }) {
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
 * Math in a message (UIC-CHAT-26.6). Until it typesets, when it does not, and without a renderer,
 * the reader sees the source as written, so a message never shows an error box.
 */
export function ChatMath({
  atom,
  renderer,
}: {
  atom: ChatMathAtom;
  renderer: MathRenderer | undefined;
}) {
  if (renderer) return <TypesetMath atom={atom} renderer={renderer} />;
  return (
    <span {...hooks.slot('math', { display: atom.display ? 'display' : 'inline' })}>
      <MathSource atom={atom} />
    </span>
  );
}
