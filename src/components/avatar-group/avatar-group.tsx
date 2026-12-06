'use client';

import type { ReactNode } from 'react';
import type { BaseProps, RefProps, Size } from '../../core/props.js';
import { assignOccurrenceKeys } from '../../utils/stable-keys.js';
import { type AvatarIdentity, type AvatarProps, AvatarSizeContext } from '../avatar/avatar.js';
import { avatarGroupHooks as hooks } from './avatar-group-hooks.js';
import { AvatarGroupListTrigger } from './avatar-group-list.js';
import { AvatarGroupPeople } from './avatar-group-people.js';
import { usePresenceLabels, windowPeople } from './avatar-group-window.js';

export interface AvatarGroupPerson
  extends AvatarIdentity, Pick<AvatarProps, 'status' | 'statusLabel'> {
  /** Stable identity, retained across reordering and passed to person actions. */
  id: string;
  /** Secondary text in the full list, such as a role. */
  description?: string | undefined;
}
export type AvatarGroupSize = Extract<Size, 'xs' | 'sm' | 'md' | 'lg'>;
export type AvatarGroupLayout = 'stack' | 'strip' | 'dots';
export type AvatarGroupOverflow = 'count' | 'menu';

interface AvatarGroupCommonProps extends BaseProps, RefProps<HTMLSpanElement> {
  /** Avatar size. Defaults to md. */
  size?: AvatarGroupSize | undefined;
  /** Names the group; defaults to the people it contains. */
  'aria-label'?: string | undefined;
}

/** A group that manages a collection of identities, its window and its overflow. */
export interface AvatarGroupManagedProps
  extends
    AvatarGroupCommonProps,
    Pick<AvatarProps, 'colorCount' | 'variant' | 'nameTooltip' | 'cardTrigger'> {
  /** The people in display order, including optional presence status. */
  people: readonly AvatarGroupPerson[];
  children?: never;
  /** Maximum visible people; the rest join the overflow count. Defaults to all. */
  maxVisible?: number | undefined;
  /** Additional people already omitted from the supplied list. */
  overflowCount?: number | undefined;
  /** Names announced for the additional overflow count. */
  hiddenNames?: readonly string[] | undefined;
  /** Overlapping avatars, a spaced presence strip, or decorative dots. Defaults to stack. */
  layout?: AvatarGroupLayout | undefined;
  /** Makes the whole group one button that lists everyone; the avatars are then not pressable. */
  showsList?: boolean | undefined;
  /** Makes each avatar pressable and reports the pressed person; unused with `showsList`. */
  onPersonAction?: ((id: string) => void) | undefined;
  /** A person card opened from a visible avatar; unused with `showsList`. */
  renderCard?: ((person: AvatarGroupPerson) => ReactNode) | undefined;
  /** Lists the hidden people from the overflow count. Defaults to count. */
  overflow?: AvatarGroupOverflow | undefined;
}

/** A group of caller-composed avatars and an optional `AvatarGroupCount`. */
export interface AvatarGroupComposedProps extends AvatarGroupCommonProps {
  people?: never;
  /** Composed avatars and an optional count. */
  children?: ReactNode;
  /** Overlapping avatars or a spaced strip. Defaults to stack. */
  layout?: Exclude<AvatarGroupLayout, 'dots'> | undefined;
}

export type AvatarGroupProps = AvatarGroupManagedProps | AvatarGroupComposedProps;

function ManagedAvatarGroup({
  people,
  maxVisible,
  overflowCount,
  hiddenNames,
  layout = 'stack',
  size = 'md',
  variant,
  colorCount,
  onPersonAction,
  renderCard,
  overflow = 'count',
  nameTooltip,
  cardTrigger,
  showsList = false,
  'aria-label': ariaLabel,
  className,
  ...rest
}: AvatarGroupManagedProps) {
  const presence = windowPeople({ people, maxVisible, overflowCount });
  const labels = usePresenceLabels({
    people,
    hiddenNames,
    ariaLabel,
    hidden: presence.hidden,
    overflow: presence.overflow,
  });
  if (presence.visible.length === 0 && presence.overflow === 0) return null;
  const content = (
    <AvatarGroupPeople
      presence={presence}
      labels={labels}
      layout={layout}
      size={size}
      variant={variant}
      colorCount={colorCount}
      onPersonAction={onPersonAction}
      renderCard={renderCard}
      overflow={overflow}
      nameTooltip={nameTooltip}
      cardTrigger={cardTrigger}
      isList={showsList}
    />
  );
  return (
    <span
      {...rest}
      {...hooks.root({ className, data: { layout, size, overflow, showsList } })}
      {...(layout === 'dots'
        ? { 'aria-hidden': true }
        : { role: 'group', 'aria-label': labels.group })}
    >
      {showsList && layout !== 'dots' ? (
        <AvatarGroupListTrigger
          people={assignOccurrenceKeys(people, (person) => person.id)}
          colorCount={colorCount}
        >
          {content}
        </AvatarGroupListTrigger>
      ) : (
        content
      )}
    </span>
  );
}

/** Groups caller-composed avatars, or manages a collection of identities and its overflow. */
export function AvatarGroup(props: AvatarGroupProps) {
  return props.people === undefined ? (
    <ComposedAvatarGroup {...props} />
  ) : (
    <ManagedAvatarGroup {...props} />
  );
}

function ComposedAvatarGroup({
  children,
  layout = 'stack',
  size = 'md',
  className,
  id,
  ref,
  'aria-label': label,
  ...rest
}: AvatarGroupComposedProps) {
  return (
    <span
      {...hooks.root({ className, props: rest, data: { layout, size } })}
      id={id}
      ref={ref}
      role="group"
      aria-label={label}
    >
      <AvatarSizeContext value={size}>{children}</AvatarSizeContext>
    </span>
  );
}

export type { AvatarGroupCountProps } from './avatar-group-count.js';
export { AvatarGroupCount } from './avatar-group-count.js';
