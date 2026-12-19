'use client';

import { createContext, type ReactNode, type RefObject, use, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { OpenStateProps } from '../../core/events.js';
import { ChevronDownGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { FLUSH_OVERLAY_OFFSET } from '../../utils/overlay-defaults.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { Avatar } from '../avatar/avatar.js';
import { Button } from '../button/button.js';
import { Icon } from '../icon/icon.js';
import { Menu, MenuOverlay, MenuTrigger } from '../menu/menu.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';

export interface DockPanelUserMenuProps
  extends BaseProps, OpenStateProps, RefProps<HTMLDivElement> {
  /** The signed-in person's display name, beside the avatar and in its tooltip while collapsed. */
  name: string;
  /** A short line after the name, such as the person's role. */
  description?: ReactNode;
  /** The avatar's picture URL; without one the avatar draws the initials. */
  avatarSrc?: string | undefined;
  /** Initials instead of the ones derived from `name`. */
  initials?: string | undefined;
  /** Stable key for the avatar's derived color. Defaults to `name`. */
  colorKey?: string | undefined;
  /** A decoration on the avatar's corner while the panel is expanded, such as a flag. */
  avatarBadge?: ReactNode;
  /**
   * The button's accessible name. Expanded, the visible name and description name it by default;
   * compact, a hidden `userMenuFor` text from the provider does.
   */
  label?: string | undefined;
  /** Names the menu. Defaults to the provider's `userActions` text. */
  menuLabel?: string | undefined;
  /** The menu's sections and items (`MenuSection`, `MenuItem`). */
  children: ReactNode;
  /** Receives the key of each activated item. */
  onAction?: ((key: Key) => void) | undefined;
}

/** What the panel tells its user menu: whether it draws in the collapsed rail, and how to expand. */
interface DockPanelUserMenuPlacement {
  isCompact: boolean;
  /** The panel's root, which the open menu stays inside. */
  panel: HTMLElement | null;
  /** Expands the collapsed docked panel; absent while it cannot expand. */
  onExpand: (() => void) | undefined;
}

export const DockPanelUserMenuContext = createContext<DockPanelUserMenuPlacement | null>(null);

const userMenuHooks = createHooks('dock-panel-user-menu', [
  'button',
  'avatar',
  'identity',
  'name',
  'description',
  'caret',
  'popover',
  'menu',
]);

interface UserMenuButtonProps extends DockPanelUserMenuProps {
  isCompact: boolean;
  isOpen: boolean;
}

/** The identity button: the avatar, then, unless compact, the name, the description and a caret. */
function UserMenuButton(props: UserMenuButtonProps) {
  const { name, description, isCompact, isOpen } = props;
  const strings = useText(commonStrings);
  return (
    <Button
      variant="bare"
      content="parts"
      size={isCompact ? 'lg' : 'sm'}
      fullWidth={!isCompact}
      align={isCompact ? 'center' : 'start'}
      tooltip={isCompact && !isOpen ? name : undefined}
      aria-label={isCompact ? undefined : props.label}
      className={userMenuHooks.slotClass('button')}
    >
      <Avatar
        className={userMenuHooks.slotClass('avatar')}
        name={name}
        src={props.avatarSrc}
        initials={props.initials}
        colorKey={props.colorKey}
        size={isCompact ? 'md' : 'sm'}
        variant="outlined"
        badge={isCompact || isEmptyNode(props.avatarBadge) ? undefined : props.avatarBadge}
        decorative
      />
      {isCompact ? (
        <VisuallyHidden as="span">{props.label ?? strings.userMenuFor(name)}</VisuallyHidden>
      ) : (
        <>
          <span {...userMenuHooks.slot('identity')}>
            <span {...userMenuHooks.slot('name')}>{name}</span>
            {isEmptyNode(description) ? null : (
              <>
                {' '}
                <small {...userMenuHooks.slot('description')}>{description}</small>
              </>
            )}
          </span>
          <Icon
            {...userMenuHooks.slot('caret', { open: isOpen })}
            icon={ChevronDownGlyph}
            size="sm"
          />
        </>
      )}
    </Button>
  );
}

interface UserMenuSurfaceProps {
  anchorRef: RefObject<HTMLDivElement | null>;
  label: string;
  isCompact: boolean;
  panel: HTMLElement | null;
  onAction: ((key: Key) => void) | undefined;
  children: ReactNode;
}

/**
 * The menu, above the whole foot and as wide as it, with no gap between them, so the foot reads
 * as growing upward. It never flips below the foot and stays inside the panel, scrolling when the
 * panel is too short. Over a rail that stays collapsed (a drawer layout), it keeps the menu's own
 * width, which the rail cannot hold, and publishes `data-compact`.
 */
function UserMenuSurface({
  anchorRef,
  label,
  isCompact,
  panel,
  onAction,
  children,
}: UserMenuSurfaceProps) {
  return (
    <MenuOverlay
      className={userMenuHooks.slotClass('popover')}
      triggerRef={anchorRef}
      placement="top start"
      offset={FLUSH_OVERLAY_OFFSET}
      containerPadding={FLUSH_OVERLAY_OFFSET}
      shouldFlip={false}
      boundaryElement={isCompact ? undefined : panel}
      matchTriggerWidth={!isCompact}
      data-compact={isCompact || undefined}
    >
      <Menu className={userMenuHooks.slotClass('menu')} aria-label={label} onAction={onAction}>
        {children}
      </Menu>
    </MenuOverlay>
  );
}

/**
 * The signed-in person at the foot of a `DockPanel`: an identity button (avatar, name, description
 * and a caret that turns when the menu opens) that opens the person's menu above the foot, as wide
 * as the panel. In the collapsed rail it draws the avatar alone, named in a tooltip. Outside a
 * `DockPanel` it draws expanded.
 */
export function DockPanelUserMenu({ ref, ...props }: DockPanelUserMenuProps) {
  const { isOpen: openProp, defaultOpen = false, onOpenChange, className, children } = props;
  const placement = use(DockPanelUserMenuContext);
  const isCompact = placement?.isCompact ?? false;
  const anchorRef = useRef<HTMLDivElement>(null);
  const rootRef = useMergedRefs(ref, anchorRef);
  const strings = useText(commonStrings);
  const [isOpen, setOpen] = useControllableState(openProp, defaultOpen, onOpenChange);
  // Opened from the collapsed rail, the menu expands the panel, so it opens as wide as the panel.
  const changeOpen = (next: boolean) => {
    if (next && isCompact) placement?.onExpand?.();
    setOpen(next);
  };
  return (
    <div
      {...userMenuHooks.root({ className, props, data: { compact: isCompact, open: isOpen } })}
      ref={rootRef}
    >
      <MenuTrigger isOpen={isOpen} onOpenChange={changeOpen}>
        <UserMenuButton {...props} isCompact={isCompact} isOpen={isOpen} />
        <UserMenuSurface
          anchorRef={anchorRef}
          label={props.menuLabel ?? strings.userActions}
          isCompact={isCompact}
          panel={placement?.panel ?? null}
          onAction={props.onAction}
        >
          {children}
        </UserMenuSurface>
      </MenuTrigger>
    </div>
  );
}
