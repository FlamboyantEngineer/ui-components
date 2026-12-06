'use client';

import { useControllableState } from '../core/controllable-state.js';
import type { OpenStateProps } from '../core/events.js';
import { useCloseWhenLocked } from './use-close-when-locked.js';

/**
 * A field popover's open state, which the owner may control through `OpenStateProps`. While the
 * field is locked (read-only or disabled) it is drawn closed whatever `isOpen` says and refuses to
 * open; one open when the field locks closes through the ordinary close.
 */
export function useLockedOpenState(props: OpenStateProps, isLocked: boolean) {
  const [isOpen, setOpen] = useControllableState(
    props.isOpen,
    Boolean(props.defaultOpen),
    props.onOpenChange,
  );
  useCloseWhenLocked(isOpen, isLocked, () => setOpen(false));
  const changeOpen = (next: boolean) => {
    if (next && isLocked) return;
    setOpen(next);
  };
  return { isOpen: isOpen && !isLocked, changeOpen };
}
