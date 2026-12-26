'use client';

// A tool call's approval: the request with its buttons and deny reason form, then the decision.

import { type FocusEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CallbackResult } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import {
  chatToolStrings,
  commonStrings,
  contentStrings,
  reviewStrings,
} from '../../core/strings/index.js';
import { containsFocus } from '../../utils/focus-target.js';
import { isNode } from '../../utils/is-element.js';
import { useLatest } from '../../utils/use-latest.js';
import { Button } from '../button/button.js';
import { useTranscriptNotice } from '../chat-transcript/chat-transcript.js';
import { Form } from '../form/form.js';
import { PlainTextField } from '../text-field/text-field.js';
import { toolCallHooks as hooks } from './tool-call-hooks.js';
import type { ToolCallApprovalState } from './use-tool-call-approval.js';

/** The reader's decision on an approval: approved once, denied, or always allowed. */
export type ChatToolCallDecision = 'approved' | 'denied' | 'always';

/** How a tool call was, or is to be, approved. */
export interface ChatToolCallApproval {
  /** Names the scope of Always allow, such as `this conversation`. */
  scopeLabel?: string | undefined;
  /** The reader's decision, once made. */
  decision?: ChatToolCallDecision | undefined;
  /** The reader's reason for a denial. */
  reason?: string | undefined;
  /** The call ran without asking because it was always allowed. */
  isAutoApproved?: boolean | undefined;
}

interface ToolCallApprovalProps {
  /** The tool call's label, which the request names. */
  label: string;
  approval: ChatToolCallApproval | undefined;
  /** The call waits for a decision that has not been made. */
  isPending: boolean;
  state: ToolCallApprovalState;
  onApprove?: (() => CallbackResult) | undefined;
  onDeny?: ((reason?: string) => CallbackResult) | undefined;
  onAlwaysAllow?: (() => CallbackResult) | undefined;
  /** Where focus goes when the approval leaves while it holds focus. */
  getFallbackFocus: () => HTMLElement | null;
}

type ActionsProps = Pick<
  ToolCallApprovalProps,
  'approval' | 'isPending' | 'state' | 'onApprove' | 'onDeny' | 'onAlwaysAllow'
>;

/**
 * Whether focus is inside the approval. Only a move to another element clears it: focus that
 * drops to the page because its element left keeps the resolved buttons, so it can return there.
 */
function useFocusWithin() {
  const [hasFocus, setHasFocus] = useState(false);
  return {
    hasFocus,
    onFocus: () => setHasFocus(true),
    onBlur: (event: FocusEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (isNode(next) && !event.currentTarget.contains(next)) setHasFocus(false);
    },
  };
}

/** Moves focus to the fallback when the approval leaves the page while it holds focus. */
function useFocusRescue(getFallbackFocus: () => HTMLElement | null) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fallbackRef = useLatest(getFallbackFocus);
  useLayoutEffect(() => {
    const container = containerRef.current;
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the latest fallback is the one to use, not the one of the render that ran the effect
      if (containsFocus(container)) fallbackRef.current()?.focus();
    };
  }, [fallbackRef]);
  return containerRef;
}

/**
 * Approve, Deny and Always allow, each for its callback; `aria-disabled` once resolved, and beside
 * a decision the host is storing. The
 * shortcuts stay published on resolved buttons, as on any disabled command, which keeps each
 * button's tooltip wrapper and so the focused element itself.
 */
function ApprovalActions({
  approval,
  isPending,
  state,
  onApprove,
  onDeny,
  onAlwaysAllow,
}: ActionsProps) {
  const strings = useText(chatToolStrings, commonStrings, contentStrings, reviewStrings);
  const { deciding, denyRef, openDenyForm } = state;
  // The decision's own button stays available: it shows the wait.
  const isBlocked = (action: typeof deciding) => deciding !== null && deciding !== action;
  const common = {
    size: 'sm',
    className: hooks.slotClass('action'),
    focusableWhenDisabled: true,
  } as const;
  return (
    <div {...hooks.slot('actions')}>
      {onApprove ? (
        <Button
          {...common}
          variant="primary"
          data-action="approve"
          shortcut="Ctrl+Enter"
          isDisabled={!isPending || isBlocked('approve')}
          isPending={deciding === 'approve'}
          onPress={state.approve}
        >
          {strings.approve}
        </Button>
      ) : null}
      {onDeny ? (
        <Button
          {...common}
          ref={denyRef}
          data-action="deny"
          shortcut="Escape"
          isDisabled={!isPending || deciding !== null}
          onPress={openDenyForm}
        >
          {strings.toolCallDeny}
        </Button>
      ) : null}
      {onAlwaysAllow ? (
        <Button
          {...common}
          data-action="always"
          isDisabled={!isPending || isBlocked('always')}
          isPending={deciding === 'always'}
          onPress={state.alwaysAllow}
        >
          {strings.toolCallAlwaysAllow(approval?.scopeLabel)}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * The optional reason for a denial, with Send and Cancel. Leaving while it holds focus, as when the
 * card shows another call, hands focus to Deny.
 */
function DenyForm({ state }: { state: ToolCallApprovalState }) {
  const strings = useText(chatToolStrings, commonStrings, contentStrings, reviewStrings);
  const formRef = useRef<HTMLFormElement>(null);
  const { rescueFocus } = state;
  useLayoutEffect(() => {
    const form = formRef.current;
    return () => {
      if (containsFocus(form)) rescueFocus();
    };
  }, [rescueFocus]);
  return (
    <Form
      ref={formRef}
      className={hooks.slotClass('deny-form')}
      onSubmit={(event) => {
        event.preventDefault();
        state.sendDenial();
      }}
    >
      <PlainTextField
        className={hooks.slotClass('reason')}
        size="sm"
        label={strings.toolCallDenyReason}
        value={state.reason}
        onChange={state.setReason}
        autoFocus={state.focusesReason}
      />
      <Button type="submit" size="sm" variant="destructive">
        {strings.send}
      </Button>
      <Button size="sm" onPress={state.closeDenyForm}>
        {strings.cancel}
      </Button>
    </Form>
  );
}

/**
 * Announces a decision made while the approval shows through the transcript around it, whose
 * message may turn busy in the same update; tells whether there is one.
 */
function useTranscriptDecision(text: string | null): boolean {
  const notice = useTranscriptNotice();
  const previous = useRef(text);
  useEffect(() => {
    if (text !== null && text !== previous.current) notice?.(text);
    previous.current = text;
  }, [notice, text]);
  return notice !== null;
}

/**
 * The approval: while pending, the request and its buttons (or the deny reason form); once
 * resolved, the decision in a status. Resolved buttons stay, `aria-disabled`, while focus is on
 * them, and focus moves to the fallback when the approval leaves while holding it.
 */
export function ToolCallApproval({ label, getFallbackFocus, ...props }: ToolCallApprovalProps) {
  const strings = useText(chatToolStrings, commonStrings, contentStrings, reviewStrings);
  const { approval, isPending, state } = props;
  const promptId = useId();
  const decisionId = useId();
  const focus = useFocusWithin();
  const containerRef = useFocusRescue(getFallbackFocus);
  const decision = approval?.decision;
  const decisionText = decision ? strings.toolCallDecision(decision, approval?.reason) : null;
  const isInTranscript = useTranscriptDecision(decisionText);
  const showsActions = isPending || focus.hasFocus;
  return (
    <div
      {...hooks.slot('approval', { decision })}
      ref={containerRef}
      role="group"
      aria-labelledby={isPending ? promptId : decisionId}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
    >
      {isPending ? (
        <p {...hooks.slot('prompt')} id={promptId}>
          {strings.toolCallApprovalPrompt(label)}
        </p>
      ) : null}
      {state.isDenying ? <DenyForm state={state} /> : null}
      {showsActions && !state.isDenying ? <ApprovalActions {...props} /> : null}
      <div {...hooks.slot('decision')} id={decisionId} role={isInTranscript ? undefined : 'status'}>
        {decisionText}
      </div>
    </div>
  );
}
