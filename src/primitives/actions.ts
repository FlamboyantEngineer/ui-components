'use client';

// Buttons, links, toolbars, keyboard hints, press events and hover.

import { runAfterTransition } from 'react-aria/private/utils/runAfterTransition';
import {
  Button as AriaButton,
  Link as AriaLink,
  ToggleButton as AriaToggleButton,
} from 'react-aria-components';

export { useHover, useKeyboard, usePress } from 'react-aria';
export type { ButtonProps, KeyboardEvent, PressEvent } from 'react-aria-components';
export {
  ButtonContext,
  FileTrigger,
  Group,
  Keyboard,
  KeyboardContext,
  Separator,
  ToggleButtonGroup,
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
export const Button = AriaButton;
export const Link = AriaLink;
export const ToggleButton = AriaToggleButton;
