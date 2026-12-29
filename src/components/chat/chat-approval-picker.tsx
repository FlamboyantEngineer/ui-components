'use client';

import { useControllableState } from '../../core/controllable-state.js';
import { ChevronDownGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatApprovalPickerStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import type { IconSource } from '../icon/icon.js';
import { Menu, MenuItem, MenuPopover, MenuSection, MenuTrigger } from '../menu/menu.js';
import { useMessageComposerControls } from '../message-composer/message-composer.js';

const hooks = createHooks('chat-approval-picker', ['level', 'menu']);

/** One of the host's approval levels, such as "Ask first" or "Automatic". */
export interface ChatApprovalLevel {
  /** Identifies the level in `level`, `defaultLevel` and `onLevelChange`. */
  id: string;
  /** Its name, on the trigger and in the menu. */
  label: string;
  /** What the assistant does on its own at this level, after its name in the menu. */
  description?: string | undefined;
  /** Drawn before its name on the trigger and in the menu. */
  icon?: IconSource;
  /**
   * Whether a chat controller approves the assistant's tool calls at this level without asking the
   * reader, while the level is available (UIC-CHAT-12.12).
   */
  autoApproves?: boolean | undefined;
  /** Keeps the level listed but out of reach. */
  isDisabled?: boolean | undefined;
  /** Why a disabled level is unavailable, shown in place of its description. */
  disabledReason?: string | undefined;
}

export interface ChatApprovalPickerProps extends RefProps<HTMLButtonElement>, BaseProps {
  /** The host's levels, in menu order. Without levels nothing renders. */
  levels: readonly ChatApprovalLevel[];
  /** The level in force, by id, controlled. */
  level?: string | undefined;
  /** The level at first, uncontrolled. Defaults to the first available level. */
  defaultLevel?: string | undefined;
  /** Called with the id of the level the reader chooses. */
  onLevelChange?: ((level: string) => void) | undefined;
  /** What the choice is called: it heads the menu and starts the trigger's name. Defaults to the `chatApproval` string. */
  label?: string | undefined;
  /**
   * Refuses to open the menu and closes an open one, the trigger staying focusable; the composer's
   * own disabled state does as well.
   */
  isDisabled?: boolean | undefined;
}

/**
 * The level in force: `id` while listed, also when it is unavailable, else the first available
 * level, else the first.
 */
export function findApprovalLevel(
  levels: readonly ChatApprovalLevel[],
  id: string | undefined,
): ChatApprovalLevel | undefined {
  return (
    levels.find((level) => level.id === id) ??
    levels.find((level) => !level.isDisabled) ??
    levels[0]
  );
}

/** A level's note in the menu: why it is unavailable, else its description. */
function toNote(level: ChatApprovalLevel): string | undefined {
  return level.isDisabled ? (level.disabledReason ?? level.description) : level.description;
}

/**
 * A compact composer control showing how much an assistant may do without asking, the level in
 * force with its icon and label, and a menu of the host's levels to change it. While the composer
 * is compact it keeps the level's label and drops its chevron, so the reader always sees what the
 * assistant may do.
 */
export function ChatApprovalPicker(props: ChatApprovalPickerProps) {
  const { className, id, ref, levels } = props;
  const strings = useText(chatApprovalPickerStrings);
  const composer = useMessageComposerControls();
  const [chosen, setChosen] = useControllableState(
    props.level,
    props.defaultLevel,
    (next) => next !== undefined && props.onLevelChange?.(next),
  );
  const current = findApprovalLevel(levels, chosen);
  if (!current) return null;
  // Disabled itself or with its composer: the trigger refuses to open and an open menu closes.
  const isDisabled = Boolean(props.isDisabled) || composer.isDisabled;
  const label = props.label ?? strings.chatApproval;
  const name = strings.chatApprovalTrigger(label, current.label);
  const choose = (key: Key) => {
    const level = levels.find((entry) => entry.id === String(key));
    if (isDisabled || !level || level.isDisabled || level.id === current.id) return;
    setChosen(level.id);
  };
  return (
    <MenuTrigger isDisabled={isDisabled}>
      <Button
        {...hooks.root({ className, props, data: { compact: composer.isCompact } })}
        id={id}
        ref={ref}
        variant="ghost"
        size="sm"
        startIcon={current.icon}
        endIcon={composer.isCompact ? undefined : ChevronDownGlyph}
        aria-label={name}
        tooltip={toNote(current) ?? name}
        isDisabled={isDisabled}
        // Disabled on its own, it stays focusable, so focus returns to it as its open menu closes.
        focusableWhenDisabled={!composer.isDisabled}
      >
        <span {...hooks.slot('level')}>{current.label}</span>
      </Button>
      <MenuPopover placement="top start">
        <Menu className={hooks.slotClass('menu')} onAction={choose} shouldCloseOnSelect>
          <MenuSection id="levels" title={label} selectionMode="single" selectedKeys={[current.id]}>
            {levels.map((level) => (
              <MenuItem
                key={level.id}
                id={level.id}
                textValue={level.label}
                icon={level.icon}
                description={toNote(level)}
                isDisabled={level.isDisabled}
                // An unavailable level stays reachable by arrow keys, so its reason can be read.
                focusableWhenDisabled
              >
                {level.label}
              </MenuItem>
            ))}
          </MenuSection>
        </Menu>
      </MenuPopover>
    </MenuTrigger>
  );
}
