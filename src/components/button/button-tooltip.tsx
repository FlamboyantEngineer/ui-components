'use client';

import {
  type ComponentProps,
  type DOMAttributes,
  type ReactNode,
  memo,
  type RefObject,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FocusableContext, TooltipTriggerStateContext } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { Shortcut, type ShortcutChord } from '../shortcut/shortcut.js';
import { Tooltip, useInCallerTrigger } from '../tooltip/tooltip.js';
import { toKeyShortcuts } from './button-state.js';

type TriggerProps = NonNullable<ComponentProps<typeof FocusableContext>['value']>;
/** The element a trigger's props go to, as React Aria types it. */
type TriggerElement = NonNullable<NonNullable<TriggerProps['ref']>['current']>;
type TriggerState = NonNullable<ComponentProps<typeof TooltipTriggerStateContext>['value']>;

interface ButtonTooltipProps {
  /** The button, which receives the hint's trigger props through React Aria's focusable context. */
  children: ReactNode;
  /** The hint; without one or a shortcut the button has no tooltip. */
  tooltip: ReactNode;
  shortcut: ShortcutChord | undefined;
}

/** The hint beside its button: the state that opens it, and the way its trigger props get across. */
interface HintLinkProps {
  liveRef: RefObject<TriggerProps | null>;
  buttonRef: RefObject<TriggerElement | null>;
  onDescribe: (id: string | undefined) => void;
}

/** A closed hint, so a trigger inside a button's content yields as in any tooltip's trigger. */
const idleState: TriggerState = {
  isOpen: false,
  shouldSkipAnimation: false,
  open() {},
  close() {},
};

/** Stands in the tooltip for the button, and hands on the trigger props meant for it. */
function HintLink({ liveRef, buttonRef, onDescribe }: HintLinkProps) {
  const props = useContext(FocusableContext);
  const describedBy = props?.['aria-describedby'];
  useLayoutEffect(() => {
    liveRef.current = props;
    mergeRefs(props?.ref)(buttonRef.current);
  });
  useLayoutEffect(() => {
    onDescribe(describedBy);
    return () => onDescribe(undefined);
  }, [describedBy, onDescribe]);
  return null;
}

/** The trigger props of a button whose tooltip is its sibling, which owns the real handlers. */
function useHintTrigger() {
  const liveRef = useRef<TriggerProps | null>(null);
  const buttonRef = useRef<TriggerElement | null>(null);
  const [describedBy, onDescribe] = useState<string>();
  const trigger = useMemo<TriggerProps>(() => {
    const handlers: DOMAttributes<TriggerElement> = {
      onPointerEnter: (event) => liveRef.current?.onPointerEnter?.(event),
      onPointerMove: (event) => liveRef.current?.onPointerMove?.(event),
      onPointerLeave: (event) => liveRef.current?.onPointerLeave?.(event),
      onPointerDown: (event) => liveRef.current?.onPointerDown?.(event),
      onFocus: (event) => liveRef.current?.onFocus?.(event),
      onBlur: (event) => liveRef.current?.onBlur?.(event),
      onKeyDown: (event) => liveRef.current?.onKeyDown?.(event),
      onKeyUp: (event) => liveRef.current?.onKeyUp?.(event),
    };
    return { ...handlers, 'aria-describedby': describedBy, ref: buttonRef };
  }, [describedBy]);
  return { trigger, link: { liveRef, buttonRef, onDescribe } };
}

interface ButtonHintProps extends HintLinkProps {
  hint: ReactNode;
  shortcut: ShortcutChord | undefined;
  /** Neither a hint nor a shortcut is left: the tooltip stays closed. */
  isEmpty: boolean;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** The hint's tooltip, drawn again only when the hint changes, not each time its button renders. */
const ButtonHint = /* @__PURE__ */ memo(function ButtonHint({
  hint,
  shortcut,
  isEmpty,
  isOpen,
  onOpenChange,
  ...link
}: ButtonHintProps) {
  const content = (
    <>
      {hint}
      {hint !== null && shortcut !== undefined ? ' ' : null}
      {shortcut === undefined ? null : <Shortcut chord={shortcut} />}
    </>
  );
  return (
    <Tooltip
      content={content}
      isDisabled={isEmpty}
      isOpen={isOpen && !isEmpty}
      onOpenChange={onOpenChange}
    >
      <HintLink {...link} />
    </Tooltip>
  );
});

/**
 * A button and the `Tooltip` of its hint and shortcut, which follows the hint. The tooltip stands
 * beside the button, not around it: a button that never had either pays for none, and one that comes
 * or goes leaves the element, its ref, its content and its focus in place. In a caller's own tooltip
 * or hover card the hint yields, so that trigger keeps working.
 */
export function ButtonTooltip({ children, tooltip, shortcut }: ButtonTooltipProps) {
  // Held here, so a hint that goes while open closes its tooltip.
  const [isOpen, setOpen] = useState(false);
  const keys = shortcut && toKeyShortcuts(shortcut) ? shortcut : undefined;
  const hint = isEmptyNode(tooltip) ? null : tooltip;
  const isEmpty = hint === null && keys === undefined;
  // Once there, the tooltip stays without its hint, disabled, so it can animate out.
  const [hasTooltip, setTooltip] = useState(!isEmpty);
  if (!isEmpty && !hasTooltip) setTooltip(true);
  const inCallerTrigger = useInCallerTrigger();
  const callerTrigger = useContext(FocusableContext);
  const callerState = useContext(TooltipTriggerStateContext);
  const { trigger, link } = useHintTrigger();
  const ownTrigger = hasTooltip ? trigger : null;
  return (
    <>
      <FocusableContext value={inCallerTrigger ? callerTrigger : ownTrigger}>
        <TooltipTriggerStateContext value={inCallerTrigger ? callerState : idleState}>
          {children}
        </TooltipTriggerStateContext>
      </FocusableContext>
      {hasTooltip && !inCallerTrigger ? (
        <ButtonHint
          {...link}
          hint={hint}
          shortcut={keys}
          isEmpty={isEmpty}
          isOpen={isOpen}
          onOpenChange={setOpen}
        />
      ) : null}
    </>
  );
}
