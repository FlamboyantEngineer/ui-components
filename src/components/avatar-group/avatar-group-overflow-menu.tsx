'use client';

import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Button as AriaButton } from '../../primitives/index.js';
import type { KeyedValue } from '../../utils/stable-keys.js';
import { type AvatarProps, getDisplayName, splitAvatarIdentity } from '../avatar/avatar.js';
import { Menu, MenuItem, MenuPopover, MenuTrigger } from '../menu/menu.js';
import { UserIdentity } from '../user-identity/user-identity.js';
import type { AvatarGroupPerson } from './avatar-group.js';
import { avatarGroupHooks as hooks } from './avatar-group-hooks.js';

interface AvatarGroupOverflowMenuProps extends Pick<AvatarProps, 'colorCount'> {
  /** The `+N` count. */
  count: number;
  /** Names the button: the count and the names it hides. */
  label: string;
  /** The people past `maxVisible`, keyed for the menu. */
  hidden: Array<KeyedValue<AvatarGroupPerson>>;
  /** Reports the chosen person's id. */
  onAction?: ((id: string) => void) | undefined;
}

/** The `+N` count as a button that opens a menu of the people it hides. */
export function AvatarGroupOverflowMenu({
  count,
  label,
  hidden,
  colorCount,
  onAction,
}: AvatarGroupOverflowMenuProps) {
  const strings = useText(commonStrings);
  const ids = new Map(hidden.map(({ key, value }) => [key, value.id]));
  return (
    <MenuTrigger>
      <AriaButton {...hooks.slot('overflow')} aria-label={label}>
        {strings.overflowCount(count)}
      </AriaButton>
      <MenuPopover placement="bottom start">
        <Menu
          className={hooks.slotClass('menu')}
          aria-label={strings.morePeople(count, [])}
          onAction={(key) => {
            const id = ids.get(String(key));
            if (id !== undefined) onAction?.(id);
          }}
        >
          {hidden.map(({ key, value }) => {
            const [identity] = splitAvatarIdentity(value);
            // Named by its content: the name, then the status badge's label.
            return (
              <MenuItem key={key} id={key} textValue={getDisplayName(value.name, strings.unnamed)}>
                {() => (
                  <UserIdentity
                    {...identity}
                    colorCount={colorCount}
                    size="sm"
                    status={value.status}
                    statusLabel={value.statusLabel}
                  />
                )}
              </MenuItem>
            );
          })}
        </Menu>
      </MenuPopover>
    </MenuTrigger>
  );
}
