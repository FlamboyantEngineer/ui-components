'use client';

// Buttons, links, toolbars, keyboard hints, press events and hover.

import { type ComponentProps, createElement, type ReactElement } from 'react';
import { runAfterTransition } from 'react-aria/private/utils/runAfterTransition';
import {
  Button as AriaButton,
  Group as AriaGroup,
  Link as AriaLink,
  ToggleButton as AriaToggleButton,
  ToggleButtonGroup as AriaToggleButtonGroup,
} from 'react-aria-components';
import { hasCommandModifier } from '../utils/is-free-edit-key.js';
import { usePrimaryKeysRender } from '../utils/primary-action-keys.js';

export { useHover, useKeyboard, usePress } from 'react-aria';
export type { ButtonProps, KeyboardEvent, PressEvent } from 'react-aria-components';
export {
  ButtonContext,
  FileTrigger,
  Keyboard,
  KeyboardContext,
  Separator,
  Toolbar,
} from 'react-aria-components';

// React Aria keeps every element of the page with a running CSS transition in a page-wide map until
// each of its properties ends. An element removed while two or more are running never leaves the
// map: React Aria hears only the first `transitioncancel` (its listener is `once`), so the element
// and the whole screen it was removed with stay in memory (UIC-PRIMITIVES-3.2). React Aria drops
// detached elements only inside `runAfterTransition`, which a mouse or keyboard session never
// reaches, so one timer calls it a second after transitions start. Drop this when a pinned React
// Aria keeps its listener until the last property ends.
const transitionSweepDelay = 1000;
const noop = () => {};

function sweepRemovedTransitions() {
  // React Aria listens in the script's own document only.
  if (typeof document === 'undefined') return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  document.addEventListener('transitionrun', () => {
    timer ??= setTimeout(() => {
      timer = undefined;
      runAfterTransition(noop);
    }, transitionSweepDelay);
  });
}

sweepRemovedTransitions();

// Declared here rather than re-exported, so a bundler that loads one of them keeps the sweep above.
export const Link = AriaLink;

/** React Aria's `Button`, which leaves a dialog's Control+Enter to the dialog (UIC-PRIMITIVES-3.6). */
export function Button(props: ComponentProps<typeof AriaButton>): ReactElement {
  const keys = usePrimaryKeysRender(props, (button) => createElement('button', button));
  return createElement(AriaButton, { ...props, ...keys });
}

/** React Aria's `ToggleButton`, which leaves a dialog's Control+Enter to the dialog. */
export function ToggleButton(props: ComponentProps<typeof AriaToggleButton>): ReactElement {
  const keys = usePrimaryKeysRender(props, (button) => createElement('button', button));
  return createElement(AriaToggleButton, { ...props, ...keys });
}

/**
 * React Aria's `ToggleButtonGroup`, which leaves an arrow with Alt, Control or Meta to the browser
 * (UIC-PRIMITIVES-3.15): React Aria 3.53 moves focus on it whatever is held.
 */
export function ToggleButtonGroup({
  render,
  ...props
}: ComponentProps<typeof AriaToggleButtonGroup>): ReactElement {
  return createElement(AriaToggleButtonGroup, {
    ...props,
    render: ({ onKeyDownCapture: move, ...group }, state) => {
      const guarded: typeof group & { onKeyDownCapture: typeof move } = {
        ...group,
        onKeyDownCapture: (event) => {
          if (!event.key.startsWith('Arrow') || !hasCommandModifier(event)) move?.(event);
        },
      };
      return render ? render(guarded, state) : createElement('div', guarded);
    },
  });
}

/** React Aria's `Group`: a date picker's group leaves a dialog's Control+Enter to the dialog. */
export function Group(props: ComponentProps<typeof AriaGroup>): ReactElement {
  const keys = usePrimaryKeysRender(props, (group) => createElement('div', group));
  return createElement(AriaGroup, { ...props, ...keys });
}
