'use client';

// Math inside a text (a message, a comment): typeset once, and drawn like the Math Preview. It takes
// only that component's helpers, since its main module brings KaTeX (UIC-MATH-PREVIEW-1.5).

import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_MATH_MAX_LENGTH,
  renderMathMarkup,
} from '../components/math-preview/math-markup.js';
import { mathPreviewHooks as hooks } from '../components/math-preview/math-preview-hooks.js';
import { useProviderRenderer } from '../components/math-preview/math-render.js';
import type { HookProps } from '../core/hooks.js';
import type { MathRenderer } from '../core/math-renderer.js';
import { useText } from '../core/provider.js';
import { codeStrings } from '../core/strings/index.js';
import { useLatest } from './use-latest.js';
import { useScrollOverflow } from './use-scroll-overflow.js';

/** The hooks of the text a math span is in. */
interface MathTextHooks {
  slot: (slot: 'math' | 'math-source', data?: { display: string; status?: string }) => HookProps;
}

/** Math found in a text: its LaTeX source, and whether it is display math. */
interface MathSpan {
  /** The math as written, with its dollars. */
  raw: string;
  source: string;
  display: boolean;
}

/** How a math span stands: typesetting, typeset as `math`, or refused with a `message`. */
interface MathTextState {
  status: 'pending' | 'ready' | 'invalid';
  math: ReactNode;
  message: string | null;
}

/** An answer: what was asked, of which renderer when it is the provider's, and how it stands. */
interface SettledMath {
  key: string;
  service: MathRenderer | null;
  state: MathTextState;
}

/** How many typeset sources are kept for each renderer. */
const keptCount = 200;

/** The math each renderer typeset last, so a message that mounts again draws it at once. */
const typesetMath = new WeakMap<MathRenderer, Map<string, ReactNode>>();

/** Keeps one typeset source, letting go of the oldest one past the limit. */
function keepMath(renderer: MathRenderer, key: string, math: ReactNode) {
  const kept = typesetMath.get(renderer) ?? new Map<string, ReactNode>();
  typesetMath.set(renderer, kept);
  kept.delete(key);
  kept.set(key, math);
  const [oldest] = kept.keys();
  if (kept.size > keptCount && oldest !== undefined) kept.delete(oldest);
}

const pendingMath: MathTextState = { status: 'pending', math: null, message: null };

function readyMath(math: ReactNode): MathTextState {
  // Markup without a `<math>` element draws nothing, so the source stays.
  return math === null ? pendingMath : { status: 'ready', math, message: null };
}

/**
 * The span typeset by `renderer` through the Math Preview's MathML allow-list. A new renderer
 * function keeps the math shown, and typesets what comes next; another renderer of the provider
 * also typesets the math shown again, which stays until it answers. An answer for an older source
 * or renderer, or one after unmounting, is dropped. Source longer than the Math Preview typesets is
 * refused.
 */
function useMathText({ source, display }: MathSpan, renderer: MathRenderer): MathTextState {
  const key = `${display ? 'display' : 'inline'}\n${source}`;
  const strings = useText(codeStrings);
  const isTooLong = source.length > DEFAULT_MATH_MAX_LENGTH;
  const latest = useLatest(renderer);
  const service = useProviderRenderer(renderer);
  const [settled, setSettled] = useState<SettledMath | null>(null);
  const kept = isTooLong ? undefined : typesetMath.get(renderer)?.get(key);
  const isSettled = settled?.key === key && settled.service === service;
  // Drawn at once, and held in state so it stays while another renderer typesets it again.
  if (!isSettled && kept !== undefined) setSettled({ key, service, state: readyMath(kept) });
  useEffect(() => {
    const asked = latest.current;
    if (isTooLong || typesetMath.get(asked)?.has(key)) return undefined;
    let isCurrent = true;
    const settle = (state: MathTextState) => {
      if (isCurrent) setSettled({ key, service, state });
    };
    const refuse = (message: string) => settle({ status: 'invalid', math: null, message });
    Promise.resolve()
      .then(() => asked(source, { displayMode: display }))
      .then(
        (answer) => {
          if (!answer.ok) return refuse(answer.message);
          const math = renderMathMarkup(answer.mathml);
          keepMath(asked, key, math);
          return settle(readyMath(math));
        },
        // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
        (error: unknown) => refuse(error instanceof Error ? error.message : String(error)),
      );
    return () => {
      isCurrent = false;
    };
  }, [key, source, display, isTooLong, latest, service]);
  if (isTooLong) {
    const message = strings.mathTooLong(DEFAULT_MATH_MAX_LENGTH);
    return { status: 'invalid', math: null, message };
  }
  return settled?.key === key ? settled.state : pendingMath;
}

/** Typeset math. Math wider than its text scrolls inside it, and then takes keyboard focus. */
function MathTextBox({ display, children }: { display: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const isOverflowing = useScrollOverflow(ref);
  return (
    <span {...hooks.root({ data: { display, status: 'ready' } })}>
      <span
        ref={ref}
        {...hooks.slot('math', { overflowing: isOverflowing })}
        tabIndex={isOverflowing ? 0 : undefined}
      >
        {children}
      </span>
    </span>
  );
}

function TypesetMath({ atom, renderer, hooks: owner }: MathTextProps & { renderer: MathRenderer }) {
  const display = atom.display ? 'display' : 'inline';
  const { status, math, message } = useMathText(atom, renderer);
  return (
    <span {...owner.slot('math', { display, status })} title={message ?? undefined}>
      {status === 'ready' ? (
        <MathTextBox display={display}>{math}</MathTextBox>
      ) : (
        <MathSource atom={atom} hooks={owner} />
      )}
    </span>
  );
}

/** The math's source as written, with its dollars. */
function MathSource({ atom, hooks: owner }: Pick<MathTextProps, 'atom' | 'hooks'>) {
  return (
    <span {...owner.slot('math-source')} dir="ltr">
      {atom.raw}
    </span>
  );
}

interface MathTextProps {
  atom: MathSpan;
  renderer: MathRenderer | undefined;
  hooks: MathTextHooks;
}

/**
 * Math in a message or a comment (UIC-CHAT-26.6, UIC-COMMENT-THREAD-3.7). Until it typesets, when it
 * does not, and without a renderer, the reader sees the source as written, so a text never shows an
 * error box.
 */
export function MathText({ atom, renderer, hooks: owner }: MathTextProps) {
  if (renderer) return <TypesetMath atom={atom} renderer={renderer} hooks={owner} />;
  return (
    <span {...owner.slot('math', { display: atom.display ? 'display' : 'inline' })}>
      <MathSource atom={atom} hooks={owner} />
    </span>
  );
}
