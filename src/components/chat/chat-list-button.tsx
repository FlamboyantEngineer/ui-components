'use client';

import { type KeyboardEvent, type MouseEvent, type ReactNode, useContext } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { OpenStateProps } from '../../core/events.js';
import { ChevronDownGlyph, HistoryGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, Placement } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { chatListStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { OverlayTriggerStateContext } from '../../primitives/index.js';
import { isElement } from '../../utils/is-element.js';
import { Button, type ButtonProps } from '../button/button.js';
import type { IconSource } from '../icon/icon.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { ChatList, type ChatListProps } from './chat-list.js';

export interface ChatListButtonProps
  extends
    Omit<ChatListProps, 'ref' | 'className' | 'id' | 'autoFocus'>,
    OpenStateProps,
    Pick<ButtonProps, 'variant' | 'size' | 'isDisabled' | 'tooltip' | 'ref'>,
    BaseProps {
  /** The button's text, or its accessible name when `iconOnly` (then it must be text). */
  label: ReactNode;
  /** Drawn before the label, or alone when `iconOnly`. Defaults to the `history` glyph when `iconOnly`. */
  icon?: IconSource;
  /** Draws the button showing only `icon`. */
  iconOnly?: boolean | undefined;
  /** Draws a caret after the label. Defaults to true. */
  showCaret?: boolean | undefined;
  /** Where the list opens against the button. Defaults to `bottom start`. */
  placement?: Placement | undefined;
}

const hooks = createHooks('chat-list-button', ['caret', 'popover', 'panel']);

/** The button that opens the list, publishing the open state. */
function ListButton({
  label,
  icon,
  iconOnly,
  showCaret,
  variant,
  className,
  ...rest
}: Pick<
  ChatListButtonProps,
  | 'label'
  | 'icon'
  | 'iconOnly'
  | 'showCaret'
  | 'variant'
  | 'size'
  | 'isDisabled'
  | 'tooltip'
  | 'ref'
> &
  BaseProps) {
  const isOpen = useContext(OverlayTriggerStateContext)?.isOpen ?? false;
  const props = { ...rest, ...hooks.root({ className, props: rest, data: { open: isOpen } }) };
  if (iconOnly) {
    return (
      <Button
        {...props}
        variant={variant ?? 'ghost'}
        icon={icon ?? HistoryGlyph}
        label={typeof label === 'string' ? label : ''}
      />
    );
  }
  return (
    <Button
      {...props}
      variant={variant ?? 'secondary'}
      startIcon={icon}
      endIcon={
        showCaret ? (
          <Glyph icon={ChevronDownGlyph} className={hooks.slotClass('caret')} />
        ) : undefined
      }
    >
      {label}
    </Button>
  );
}

/**
 * Closes the popover when the reader presses the conversation that is already open, which changes no
 * selection and so calls no `onSelectionChange`: a click, or Enter or Space, on the selected row.
 */
function closeOnOpenRow(
  event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>,
  close: () => void,
) {
  if ('key' in event && event.key !== 'Enter' && event.key !== ' ') return;
  if (!isElement(event.target)) return;
  if (event.target.closest('[role="row"]')?.getAttribute('aria-selected') === 'true') close();
}

/**
 * A button that opens a `ChatList` in a popover, for a conversation switcher in a narrow header.
 * Opening a conversation or starting a new one closes the popover; focus moves into the list on
 * open (the search field when shown, else the selected row) and back to the button on close.
 */
export function ChatListButton({
  label,
  icon,
  iconOnly = false,
  showCaret = true,
  variant,
  size,
  isDisabled,
  tooltip,
  ref,
  className,
  isOpen,
  defaultOpen,
  onOpenChange,
  placement = 'bottom start',
  onSelectionChange,
  onNew,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...list
}: ChatListButtonProps) {
  const strings = useText(chatListStrings, commonStrings, contentStrings);
  const [open, setOpen] = useControllableState(isOpen, defaultOpen ?? false, onOpenChange);
  const close = () => setOpen(false);
  const popoverName = ariaLabelledby ? undefined : (ariaLabel ?? strings.conversations);
  return (
    <PopoverTrigger isOpen={open} onOpenChange={setOpen}>
      <ListButton
        {...{
          label,
          icon,
          iconOnly,
          showCaret,
          variant,
          size,
          isDisabled,
          tooltip,
          ref,
          className,
        }}
      />
      <Popover
        placement={placement}
        className={hooks.slotClass('popover')}
        aria-label={popoverName}
        aria-labelledby={ariaLabelledby}
      >
        {/* Hears presses on the rows, which the grid list's own keys and selection already handle. */}
        <div
          {...hooks.slot('panel')}
          onClickCapture={(event) => closeOnOpenRow(event, close)}
          onKeyUpCapture={(event) => closeOnOpenRow(event, close)}
        >
          <ChatList
            {...list}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledby}
            autoFocus
            onSelectionChange={(id) => {
              close();
              onSelectionChange?.(id);
            }}
            onNew={
              onNew
                ? () => {
                    close();
                    onNew();
                  }
                : undefined
            }
          />
        </div>
      </Popover>
    </PopoverTrigger>
  );
}
