'use client';

// What the collapsible parts of a property panel (sections and cards) share.

import { createContext, useContext, useId, useLayoutEffect } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { DisclosureGroupStateContext } from '../../primitives/index.js';
import { booleanCodec } from '../../utils/json-codec.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';

/**
 * While the panel manages its sections without starting keys, each section tells it once, as it
 * mounts, whether it starts open (`defaultExpanded`). Until the panel has recorded that, the
 * section shows its own start, so the first render (a server render included) already draws the
 * open sections.
 */
interface SectionStart {
  /** Records a section's start, once per key. */
  register: (key: Key, isExpanded: boolean) => void;
  /** The sections whose start the panel has recorded. */
  seen: ReadonlySet<Key>;
  /** Whether a section that starts open may show open: in an accordion only while none is. */
  canOpen: boolean;
}

export const SectionStartContext = createContext<SectionStart | null>(null);

/** Whether a section or card is open, which the caller may control. */
export interface PropertyExpansionProps {
  /** Whether it is open, controlled. */
  isExpanded?: boolean | undefined;
  /** Whether it starts open, uncontrolled. */
  defaultExpanded?: boolean | undefined;
  /** Called when it opens or closes. */
  onExpandedChange?: ((isExpanded: boolean) => void) | undefined;
}

interface ScopedExpansionOptions {
  /** Whether a query is active. */
  isFiltering: boolean;
  /** Whether the part is expanded while a query is active. */
  isExpandedWhileFiltering: boolean;
  isExpanded?: boolean | undefined;
  /** The state a group around the part gives it, over its own, which returns once the group goes. */
  groupExpanded?: boolean | undefined;
  defaultExpanded: boolean;
  onExpandedChange?: ((isExpanded: boolean) => void) | undefined;
  /** Remembers an uncontrolled state through the provider storage under this key. */
  persistKey?: string | undefined;
}

interface ScopedExpansion {
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
}

/** A part's disclosure state, and the way to open it to reveal a field inside, query or not. */
interface RevealableExpansion {
  expansion: ScopedExpansion;
  /** Opens the part unless it is open: its own state, or through `onExpandedChange` when controlled. */
  reveal: () => void;
}

/**
 * Disclosure state for a part that follows its caller, its stored value or the user, and that a
 * query opens: while one is active the part shows `isExpandedWhileFiltering` and ignores presses,
 * and the state the user chose returns when the query clears.
 */
export function useScopedExpansion({
  isFiltering,
  isExpandedWhileFiltering,
  isExpanded,
  groupExpanded,
  defaultExpanded,
  onExpandedChange,
  persistKey,
}: ScopedExpansionOptions): RevealableExpansion {
  const [ownExpanded, change] = usePersistedValue({
    value: isExpanded,
    defaultValue: defaultExpanded,
    onChange: onExpandedChange,
    persistKey,
    codec: booleanCodec,
  });
  const isOpen = groupExpanded ?? ownExpanded;
  return {
    expansion: {
      isExpanded: isFiltering ? isExpandedWhileFiltering : isOpen,
      onExpandedChange(next) {
        if (!isFiltering) change(next);
      },
    },
    // The open state the part returns to once a query lifts.
    reveal: () => {
      if (!isOpen) change(true);
    },
  };
}

/**
 * A section's disclosure state: while the panel opens and closes its sections (React Aria's
 * disclosure group), the panel's state for the key `id` (a generated key without one), which a
 * query still overrides; otherwise the section's own, as `useScopedExpansion` keeps it.
 */
export function useSectionExpansion({
  id,
  onExpandedChange,
  persistKey,
  ...options
}: ScopedExpansionOptions & { id: Key | undefined }): RevealableExpansion {
  const group = useContext(DisclosureGroupStateContext);
  const start = useContext(SectionStartContext);
  const register = start?.register;
  const generatedId = useId();
  const key = id ?? generatedId;
  const { defaultExpanded } = options;
  useLayoutEffect(() => {
    register?.(key, defaultExpanded);
  }, [register, key, defaultExpanded]);
  const startsOwn = start !== null && !start.seen.has(key);
  const isOpenInGroup = startsOwn
    ? defaultExpanded && start.canOpen
    : Boolean(group?.expandedKeys.has(key));
  return useScopedExpansion({
    ...options,
    groupExpanded: group ? isOpenInGroup : undefined,
    onExpandedChange(next) {
      group?.toggleKey(key);
      onExpandedChange?.(next);
    },
    persistKey: group ? undefined : persistKey,
  });
}

/** The mark of a section or card that holds a property overriding an inherited value. */
export function OverrideMark({ className }: { className: string }) {
  const strings = useText(commonStrings);
  return <span className={className} role="img" aria-label={strings.containsOverrides} />;
}
