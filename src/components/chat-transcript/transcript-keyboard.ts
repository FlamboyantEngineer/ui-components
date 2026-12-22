import type { FocusEvent, KeyboardEvent } from 'react';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isElement, isNode } from '../../utils/is-element.js';
import { listTabbables } from '../../utils/tabbable.js';
import { isInTextControl } from '../../utils/text-control-keys.js';
import type { RevealAlignment } from './transcript-geometry.js';
import type { TranscriptRegistry } from './transcript-registry.js';
import { findOwner, type TabbablesManager, type TranscriptOwner } from './transcript-tabbables.js';

/** What the keyboard model needs from the transcript. */
export interface TranscriptNavigation {
  registry: TranscriptRegistry;
  tabbables: TabbablesManager;
  /** Every message's key, oldest first, mounted or not. */
  messageKeys(): readonly string[];
  /** Moves focus to a message, mounting it first when needed, and brings it into view. */
  focusMessage(key: string, align: RevealAlignment): void;
  /**
   * The focused message's key, or `null` once focus leaves the feed; `isLeaving` when it went on to
   * another element, such as an overlay the message opened.
   */
  onActiveChange(key: string | null, isLeaving?: boolean): void;
  /** Native Page Up or Page Down scrolling began from a message. */
  onPage(source: HTMLElement): void;
  cancelPaging: () => void;
  /** A second Escape, from a message, leaves the transcript. */
  onEscape?: (() => void) | undefined;
}

/** Where Up, Down, Home and End go from `current`, and how the target comes into view. */
function resolveMove(
  key: string,
  current: string,
  keys: readonly string[],
): { target: string | undefined; align: RevealAlignment } | null {
  const index = keys.indexOf(current);
  if (index === -1) return null;
  if (key === 'ArrowUp') return { target: keys[Math.max(0, index - 1)], align: 'nearest' };
  if (key === 'ArrowDown') return { target: keys[index + 1] ?? current, align: 'nearest' };
  if (key === 'Home') return { target: keys[0], align: 'start' };
  if (key === 'End') return { target: keys.at(-1), align: 'nearest' };
  return null;
}

/** Enter moves into the message's first control, which puts its controls in the tab order. */
function enterMessage(event: KeyboardEvent, owner: TranscriptOwner, nav: TranscriptNavigation) {
  nav.tabbables.enter(owner.key);
  const [first] = listTabbables(owner.element);
  if (!first) {
    nav.tabbables.enter(null);
    return;
  }
  event.preventDefault();
  first.focus();
}

/** Keys pressed on a message itself. */
function handleMessageKey(event: KeyboardEvent, owner: TranscriptOwner, nav: TranscriptNavigation) {
  if (event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) return;
  const move = resolveMove(event.key, owner.key, nav.messageKeys());
  if (move) {
    event.preventDefault();
    if (move.target !== undefined && move.target !== owner.key) {
      nav.focusMessage(move.target, move.align);
    }
  } else if (event.key === 'Enter') {
    enterMessage(event, owner, nav);
  } else if (event.key === 'Escape' && nav.onEscape) {
    event.preventDefault();
    event.stopPropagation();
    nav.onEscape();
  } else if (event.key === 'PageUp' || event.key === 'PageDown') {
    nav.onPage(owner.element);
  }
}

/** The control Tab moves to inside a message, wrapping at either end. */
function resolveTabTarget(target: Element, controls: HTMLElement[], backwards: boolean) {
  const position = (control: HTMLElement) => target.compareDocumentPosition(control);
  if (backwards) {
    const before = controls.filter(
      (control) =>
        position(control) & Node.DOCUMENT_POSITION_PRECEDING && !control.contains(target),
    );
    return before.at(-1) ?? controls.at(-1);
  }
  const after = controls.filter(
    (control) => position(control) & Node.DOCUMENT_POSITION_FOLLOWING && !target.contains(control),
  );
  return after[0] ?? controls[0];
}

/** Moves focus from `target` to the next control of its message. */
function cycleControls(event: KeyboardEvent, target: Element, owner: TranscriptOwner) {
  const next = resolveTabTarget(target, listTabbables(owner.element), event.shiftKey);
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus();
}

/**
 * The feed's key handler: on a message, arrows, Home and End move between messages, Enter moves
 * into it and Escape leaves the transcript; inside a message, Escape returns to the message, and
 * Tab in a text control that did not use it moves to the message's next control.
 * Keys from content portalled out of the feed, such as an open menu, are left alone.
 */
export function handleTranscriptKeyDown(
  event: KeyboardEvent<HTMLElement>,
  nav: TranscriptNavigation,
) {
  const target = event.target;
  if (!isElement(target)) return;
  if (event.altKey || event.ctrlKey || event.metaKey || !event.currentTarget.contains(target)) {
    return;
  }
  const owner = findOwner(target, event.currentTarget, nav.registry);
  if (!owner) return;
  if (target === owner.element) {
    handleMessageKey(event, owner, nav);
    return;
  }
  // A composing Escape or Tab works the input method's candidates in a field inside the message.
  if (event.defaultPrevented || isComposingKey(event.nativeEvent)) return;
  if (event.key === 'Tab' && isInTextControl(target)) cycleControls(event, target, owner);
  else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    owner.element.focus();
  }
}

/**
 * Tab and Shift+Tab inside an entered message cycle through its controls. This runs before the
 * controls' own handlers, so a composite inside (a toolbar) counts as its one tab stop. A text
 * control sees Tab first (`handleTranscriptKeyDown`), since it may use it, as a completion does.
 */
export function handleTranscriptTab(event: KeyboardEvent<HTMLElement>, nav: TranscriptNavigation) {
  nav.cancelPaging();
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target;
  if (!isElement(target)) return;
  const owner = findOwner(target, event.currentTarget, nav.registry);
  if (!owner || target === owner.element || isInTextControl(target)) return;
  cycleControls(event, target, owner);
}

/** Focus on a message makes it the tab stop; focus on a control inside also enters it. */
export function handleTranscriptFocus(event: FocusEvent<HTMLElement>, nav: TranscriptNavigation) {
  const owner = findOwner(event.target, event.currentTarget, nav.registry);
  if (!owner) return;
  nav.tabbables.enter(event.target === owner.element ? null : owner.key);
  nav.onActiveChange(owner.key);
}

/** Focus leaving the feed takes the entered message's controls out of the tab order again. */
export function handleTranscriptBlur(event: FocusEvent<HTMLElement>, nav: TranscriptNavigation) {
  const next = event.relatedTarget;
  if (isNode(next) && event.currentTarget.contains(next)) return;
  nav.tabbables.enter(null);
  nav.onActiveChange(null, next !== null);
}
