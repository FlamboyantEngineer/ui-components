'use client';

import { type KeyboardEvent, type RefObject, useCallback, useRef, useState } from 'react';
import type { CallbackResult } from '../../core/props.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isThenable } from '../../utils/is-thenable.js';
import { useFocusRequest } from '../../utils/use-focus-request.js';
import { useRetainedState, useRetainedStateReset } from '../../utils/use-retained-state.js';

interface ToolCallApprovalOptions {
  /** The call's identity: a new one starts with no denial draft. */
  callId: string;
  /** The call waits for the reader's decision. */
  isPending: boolean;
  onApprove?: (() => CallbackResult) | undefined;
  onDeny?: ((reason?: string) => CallbackResult) | undefined;
  onAlwaysAllow?: (() => CallbackResult) | undefined;
}

/** What the reader can decide. */
type Decision = 'approve' | 'deny' | 'always';

/** A pending approval's state: the deny reason form and the keys that drive it. */
export interface ToolCallApprovalState {
  /** The decision the host is still storing; the card takes no other until it settles. */
  deciding: Decision | undefined;
  /** Approve, unless a decision is being stored. */
  approve: () => CallbackResult;
  /** Always allow, unless a decision is being stored. */
  alwaysAllow: () => CallbackResult;
  /** The deny reason form shows in place of the buttons. */
  isDenying: boolean;
  /** The reason typed so far. */
  reason: string;
  /** Focuses a reason form opened in this mount, without stealing focus on virtual remount. */
  focusesReason: boolean;
  setReason: (reason: string) => void;
  /** The Deny button, which Escape focuses and the closed form returns focus to. */
  denyRef: RefObject<HTMLButtonElement | null>;
  /** Deny: opens the reason form. */
  openDenyForm: () => void;
  /** Cancel: closes the form and returns focus to Deny. */
  closeDenyForm: () => void;
  /** Send: closes the form and reports the trimmed reason, or none for a blank one. */
  sendDenial: () => void;
  /** The card's capture-phase key handler. */
  onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => void;
  /** The form left while it held focus, for another call or a decision made elsewhere: focus Deny. */
  rescueFocus: () => void;
}

/** The deny reason form of one call: whether it is open and the reason typed in it. */
interface DenialDraft {
  callId: string;
  isOpen: boolean;
  reason: string;
}

function startDraft(callId: string): DenialDraft {
  return { callId, isOpen: false, reason: '' };
}

function isCommandEnter(event: KeyboardEvent<HTMLElement>): boolean {
  return event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.altKey;
}

/** Leaves a failure of a decision no button waits for to the page, as an unhandled rejection. */
function leaveToPage(result: CallbackResult) {
  if (isThenable(result)) void result.then(() => undefined);
}

/**
 * Holds one decision per call: from a callback that returns a promise until it settles, `decide`
 * runs no other.
 */
function useOneDecision(callId: string) {
  const [held, setHeld] = useState<{ callId: string; decision: Decision }>();
  // A second key press can come before React renders the first decision.
  const heldRef = useRef(held);
  const decide = (decision: Decision, run: () => CallbackResult): CallbackResult => {
    if (heldRef.current?.callId === callId) return undefined;
    const result = run();
    if (!isThenable(result)) return result;
    const holding = { callId, decision };
    heldRef.current = holding;
    setHeld(holding);
    const settle = () => {
      if (heldRef.current === holding) heldRef.current = undefined;
      setHeld((current) => (current === holding ? undefined : current));
    };
    result.then(settle, settle);
    return result;
  };
  return { deciding: held?.callId === callId ? held.decision : undefined, decide };
}

/**
 * The approval's state and keys. While the call waits for a decision and focus is in the card,
 * Ctrl+Enter or Cmd+Enter approves (or sends the denial while its form is open) and Escape
 * focuses Deny (or cancels the open form). The keys are caught before the focused control sees
 * them, so a focused button is not pressed too; Escape on Deny itself goes on to the page. The
 * draft belongs to `callId`: another call starts with the form closed and no reason.
 */
export function useToolCallApproval({
  callId,
  isPending,
  onApprove,
  onDeny,
  onAlwaysAllow,
}: ToolCallApprovalOptions): ToolCallApprovalState {
  const [stored, setStored] = useRetainedState(
    isPending ? `tool-denial:${callId}` : undefined,
    () => startDraft(callId),
  );
  const [focusesReason, setFocusesReason] = useState(false);
  const { deciding, decide } = useOneDecision(callId);
  useRetainedStateReset([`tool-denial:${callId}`], !isPending);
  const denyRef = useRef<HTMLButtonElement>(null);
  const requestFocus = useFocusRequest();
  let draft = stored;
  // Another call, or a decision made elsewhere, closes the form and forgets its reason, so a later
  // request starts clean.
  if (stored.callId !== callId || (stored.isOpen && !isPending)) {
    draft = startDraft(callId);
    setStored(draft);
  }
  const { reason } = draft;
  const isDenying = draft.isOpen && isPending && onDeny !== undefined;
  const focusDeny = useCallback(() => requestFocus(() => denyRef.current), [requestFocus]);
  const closeDenyForm = () => {
    setStored(startDraft(callId));
    focusDeny();
  };
  const sendDenial = () => {
    const trimmed = reason.trim();
    closeDenyForm();
    leaveToPage(decide('deny', () => onDeny?.(trimmed === '' ? undefined : trimmed)));
  };
  const approve = () => decide('approve', () => onApprove?.());
  const runKey = (event: KeyboardEvent<HTMLElement>): boolean => {
    if (isCommandEnter(event)) {
      if (!isDenying && !onApprove) return false;
      if (event.repeat) return true;
      if (isDenying) sendDenial();
      else leaveToPage(approve());
      return true;
    }
    if (event.key !== 'Escape' || !onDeny) return false;
    if (isDenying) closeDenyForm();
    else if (event.target === denyRef.current) return false;
    else denyRef.current?.focus();
    return true;
  };
  const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>) => {
    if (!isPending || isComposingKey(event.nativeEvent) || !runKey(event)) return;
    event.preventDefault();
    event.stopPropagation();
  };
  return {
    deciding,
    approve,
    alwaysAllow: () => decide('always', () => onAlwaysAllow?.()),
    isDenying,
    reason,
    focusesReason,
    setReason: (next) => setStored({ callId, isOpen: true, reason: next }),
    denyRef,
    openDenyForm: () => {
      setFocusesReason(true);
      setStored({ callId, isOpen: true, reason: '' });
    },
    closeDenyForm,
    sendDenial,
    onKeyDownCapture,
    rescueFocus: focusDeny,
  };
}
