'use client';

import {
  type ComponentProps,
  type DOMAttributes,
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FocusableContext, TooltipTriggerStateContext } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { Shortcut } from '../shortcut/shortcut.js';
import { useInCallerTrigger } from '../tooltip/caller-trigger.js';
import { Tooltip } from '../tooltip/tooltip.js';
import { toKeyShortcuts } from './button-state.js';

type TriggerProps = NonNullable<ComponentProps<typeof FocusableContext>['value']>;
type TriggerState = NonNullable<ComponentProps<typeof TooltipTriggerStateContext>['value']>;

interface ButtonTooltipProps {
  /** The button, which receives the hint's trigger props through React Aria's focusable context. */
  children: ReactNode;
  /** The hint; without one or a shortcut the button has no tooltip. */
  tooltip: ReactNode;
  shortcut: ComponentProps<typeof Shortcut>['chord'] | undefined;
}

/** The hint beside its button: the state that opens it, and the way its trigger props get across. */
interface HintLinkProps {
  live: RefObject<TriggerProps | null>;
  button: RefObject<Element | null>;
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
function HintLink({ live, button, onDescribe }: HintLinkProps) {
  const props = useContext(FocusableContext);
  const describedBy = props?.['aria-describedby'];
  useLayoutEffect(() => {
    live.current = props;
    if (props?.ref) props.ref.current = button.current;
  });
  useLayoutEffect(() => {
    onDescribe(describedBy);
    return () => onDescribe(undefined);
  }, [describedBy, onDescribe]);
  return null;
}

/** The trigger props of a button whose tooltip is its sibling, which owns the real handlers. */
function useHintTrigger() {
  const live = useRef<TriggerProps | null>(null);
  const button = useRef<Element | null>(null);
  const [describedBy, onDescribe] = useState<string>();
  const trigger = useMemo<TriggerProps>(() => {
    const handlers: DOMAttributes<Element> = {
      onPointerEnter: (event) => live.current?.onPointerEnter?.(event),
      onPointerMove: (event) => live.current?.onPointerMove?.(event),
      onPointerLeave: (event) => live.current?.onPointerLeave?.(event),
      onPointerDown: (event) => live.current?.onPointerDown?.(event),
      onFocus: (event) => live.current?.onFocus?.(event),
      onBlur: (event) => live.current?.onBlur?.(event),
      onKeyDown: (event) => live.current?.onKeyDown?.(event),
      onKeyUp: (event) => live.current?.onKeyUp?.(event),
    };
    return { ...handlers, 'aria-describedby': describedBy, ref: button };
  }, [describedBy]);
  return { trigger, link: { live, button, onDescribe } };
}

/**
 * A button and the `Tooltip` of its hint and shortcut, which follows the hint. The tooltip stands
 * beside the button, not around it: a button that never had either pays for none, and one that comes
 * or goes leaves the element, its ref, its content and its focus in place. In a caller's own tooltip
 * or hover card the hint yields, so that trigger keeps working.
 */
export function ButtonTooltip({ children, tooltip, shortcut }: ButtonTooltipProps) {
  // Held here, so a hint that goes while open closes its tooltip.
  const [isOpen, setOpen] = useState(false);
  const keys = shortcut && toKeyShortcuts(shortcut) ? <Shortcut chord={shortcut} /> : null;
  const hint = isEmptyNode(tooltip) ? null : tooltip;
  const isEmpty = hint === null && keys === null;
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
        <Tooltip
          content={
            <>
              {hint}
              {hint !== null && keys !== null ? ' ' : null}
              {keys}
            </>
          }
          isDisabled={isEmpty}
          isOpen={isOpen && !isEmpty}
          onOpenChange={setOpen}
        >
          <HintLink {...link} />
        </Tooltip>
      ) : null}
    </>
  );
}
