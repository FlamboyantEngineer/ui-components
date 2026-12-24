'use client';

import { type ReactNode, type RefObject, useRef } from 'react';
import { createHooks } from '../../core/hooks.js';
import type {
  BaseProps,
  NativeProps,
  PresenceStatus,
  RefProps,
  Size,
  Tone,
} from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { commonStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { formatCount, normalizeCount } from '../../utils/count.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { Icon, type IconSource, toIconProps } from '../icon/icon.js';
import { TruncationTooltip } from '../tooltip/tooltip.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { type BadgeOverflow, useBadgeCollapse } from './badge-collapse.js';

export type BadgeSize = Extract<Size, 'sm' | 'md' | 'lg'>;

/**
 * `subtle` is a tinted pill, `solid` a filled token, `outline` a bordered pill with no fill,
 * `ghost` a pill with neither fill nor border, `link` its label as link text, `status` a tone dot
 * before the label.
 */
export type BadgeVariant = 'subtle' | 'solid' | 'outline' | 'ghost' | 'link' | 'status';

export type BadgeCountVariant = Extract<BadgeVariant, 'subtle' | 'solid'>;

export type BadgePlacement = 'inline' | 'overlay';

interface BadgeCommonProps
  extends
    BaseProps,
    RefProps<HTMLSpanElement>,
    Pick<NativeProps<'span'>, 'hidden' | 'aria-hidden' | 'aria-label'> {
  /** The value's tone. Defaults to `neutral`. */
  tone?: Tone | undefined;
  /** Scale. Defaults to `md`. */
  size?: BadgeSize | undefined;
  /** Drop the pill inside chrome that already draws its own edge; tone and dot stay. */
  bare?: boolean | undefined;
}

export interface BadgeLabelProps extends BadgeCommonProps {
  /** Shape. Defaults to `subtle`. */
  variant?: BadgeVariant | undefined;
  /** The short value the badge shows. */
  children: ReactNode;
  /** A `status` badge is a polite live region unless this is `false`. */
  announce?: boolean | undefined;
  /** Soften only the status dot, keeping the label's contrast. */
  mutedDot?: boolean | undefined;
  /** A `status` badge whose status is still in progress; the stylesheet may pulse its dot. */
  isPending?: boolean | undefined;
  /** A decorative icon before the label: an imported icon component or rendered element. */
  startIcon?: IconSource;
  /** A decorative icon after the label: an imported icon component or rendered element. */
  endIcon?: IconSource;
  /**
   * How the label gives way in narrow room. `dot` (the default) cuts it with an ellipsis and draws
   * the badge as a dot of its tone once its room is narrower than the label's first letter and an
   * ellipsis; the text stays for assistive technology and in a tooltip. `truncate` keeps cutting the
   * text. `wrap` wraps a long label, such as a status sentence, onto more lines and measures nothing.
   */
  overflow?: BadgeOverflow | undefined;
  status?: never;
  count?: never;
  max?: never;
  more?: never;
  placement?: never;
  showZero?: never;
}

/** A person's presence as a `status` badge, in the provider's word for it unless given children. */
export interface BadgePresenceProps extends Omit<
  BadgeLabelProps,
  'variant' | 'status' | 'children'
> {
  variant: 'status';
  /** The presence state, published for the stylesheet, which colors the dot by it. */
  status: PresenceStatus;
  /** Replaces the provider's word for the presence state. */
  children?: ReactNode;
}

export interface BadgeCountProps extends BadgeCommonProps {
  /** The count. Shown as a whole, nonnegative number; a value that is not finite shows nothing. */
  count: number;
  /** Counts above this cap read as `max+`. Omit for the exact count. */
  max?: number | undefined;
  /** More entries exist beyond the counted ones: the count reads as `count+` and "count or more". */
  more?: boolean | undefined;
  /** `overlay` pins the count to the upper trailing corner of a positioned host. Defaults to `inline`. */
  placement?: BadgePlacement | undefined;
  /** Show a count of zero. Defaults to `true`; `false` renders nothing while the count is zero. */
  showZero?: boolean | undefined;
  /** Count appearance, independent of tone. Defaults to `subtle`. */
  variant?: BadgeCountVariant | undefined;
  children?: never;
  overflow?: never;
  announce?: never;
  mutedDot?: never;
  isPending?: never;
  status?: never;
  startIcon?: never;
  endIcon?: never;
}

export interface BadgeDotProps extends BadgeCommonProps {
  /** A tone dot with no text, such as a corner marker on an icon or avatar. */
  variant: 'dot';
  /** `overlay` pins the dot to the upper trailing corner of a positioned host. Defaults to `inline`. */
  placement?: BadgePlacement | undefined;
  children?: never;
  overflow?: never;
  count?: never;
  max?: never;
  more?: never;
  showZero?: never;
  announce?: never;
  mutedDot?: never;
  isPending?: never;
  status?: never;
  startIcon?: never;
  endIcon?: never;
}

export type BadgeProps = BadgeLabelProps | BadgePresenceProps | BadgeCountProps | BadgeDotProps;

const hooks = createHooks('badge', ['dot', 'start-icon', 'label', 'end-icon', 'accessible-label'], {
  root: 'badge',
});

function isCountBadge(props: BadgeProps): props is BadgeCountProps {
  return typeof props.count === 'number';
}

function isDotBadge(props: BadgeProps): props is BadgeDotProps {
  return props.variant === 'dot';
}

function isAriaHidden(value: NativeProps<'span'>['aria-hidden']): boolean {
  return value === true || value === 'true';
}

/** Text only assistive technology reads, in place of a visible label that differs from it. */
function AccessibleLabel({ children }: { children: string }) {
  return (
    <VisuallyHidden as="span" className={hooks.slotClass('accessible-label')}>
      {children}
    </VisuallyHidden>
  );
}

/** The text a count is read as: the caller's label, else the uncapped count ("12 or more" with `more`). */
function describeCount(
  { count, more, 'aria-label': ariaLabel }: Pick<BadgeCountProps, 'count' | 'more' | 'aria-label'>,
  strings: TextOfModules<[typeof commonStrings]>,
  locale: string,
): string {
  if (ariaLabel !== undefined) return ariaLabel;
  const exact = normalizeCount(count);
  if (exact === undefined) return '';
  return more ? strings.countOrMore(exact) : formatCount(exact, locale);
}

function CountBadge({
  count,
  max,
  more = false,
  placement = 'inline',
  tone = 'neutral',
  size = 'md',
  bare = false,
  showZero = true,
  variant = 'subtle',
  className,
  'aria-label': ariaLabel,
  ...rest
}: BadgeCountProps) {
  const strings = useText(commonStrings);
  const { locale } = useLocale();
  const exact = normalizeCount(count);
  if (exact === undefined || (!showZero && exact === 0 && !more)) return null;
  const visible = formatCount(count, locale, { max, more });
  const spoken = describeCount({ count, more, 'aria-label': ariaLabel }, strings, locale);
  const isSeparate = !isAriaHidden(rest['aria-hidden']) && spoken !== visible;
  const data = { variant, count: true, tone, size, placement, bare };

  return (
    <span {...rest} {...hooks.root({ className, data })}>
      <span {...hooks.slot('label')} aria-hidden={isSeparate || undefined}>
        {visible}
      </span>
      {isSeparate ? <AccessibleLabel>{spoken}</AccessibleLabel> : null}
    </span>
  );
}

/** A tone dot with no text: decorative, or read as its `aria-label` from visually hidden text. */
function DotBadge({
  placement = 'inline',
  tone = 'neutral',
  size = 'md',
  bare = false,
  className,
  'aria-label': ariaLabel,
  ...rest
}: BadgeDotProps) {
  const isSpoken = Boolean(ariaLabel) && !isAriaHidden(rest['aria-hidden']);
  const data = { variant: 'dot', tone, size, placement, bare };
  return (
    <span
      {...rest}
      aria-hidden={isSpoken ? rest['aria-hidden'] : true}
      {...hooks.root({ className, data })}
    >
      {isSpoken && ariaLabel ? <AccessibleLabel>{ariaLabel}</AccessibleLabel> : null}
    </span>
  );
}

/**
 * Where a label badge's `aria-label` goes: its name when it has a role, else visually hidden text
 * read in place of the visible label, since a generic element cannot carry a name.
 */
function resolveLabelName({
  role,
  ariaLabel,
  ariaHidden,
}: {
  role: 'status' | undefined;
  ariaLabel: string | undefined;
  ariaHidden: NativeProps<'span'>['aria-hidden'];
}) {
  if (role) return { name: ariaLabel, hiddenText: undefined };
  const isSpoken = Boolean(ariaLabel) && !isAriaHidden(ariaHidden);
  return { name: undefined, hiddenText: isSpoken ? ariaLabel : undefined };
}

/** A label badge's decorative icon in its slot, or nothing. */
function renderLabelIcon(source: IconSource, slot: 'start-icon' | 'end-icon') {
  return !source ? null : <Icon {...toIconProps(source)} className={hooks.slotClass(slot)} />;
}

/** The label text: wrapped in place, or cut with a tooltip that shows it whole. */
function BadgeLabel({
  ref,
  overflow,
  isHidden,
  children,
}: {
  ref: RefObject<HTMLSpanElement | null>;
  overflow: BadgeOverflow;
  isHidden: boolean;
  children: ReactNode;
}) {
  const ariaHidden = isHidden || undefined;
  if (overflow === 'wrap') {
    return (
      <span {...hooks.slot('label')} aria-hidden={ariaHidden}>
        {children}
      </span>
    );
  }
  return (
    <TruncationTooltip ref={ref} className={hooks.slotClass('label')} aria-hidden={ariaHidden}>
      {children}
    </TruncationTooltip>
  );
}

/** The provider's word for a presence, the label of a badge that is given none. */
function PresenceWord({ status }: { status: PresenceStatus }) {
  return useText(commonStrings).presenceStatus(status);
}

function LabelBadge({
  variant = 'subtle',
  children,
  announce = true,
  mutedDot,
  isPending,
  status,
  startIcon,
  endIcon,
  overflow = 'dot',
  tone = 'neutral',
  size = 'md',
  bare = false,
  className,
  'aria-label': ariaLabel,
  ...rest
}: BadgeLabelProps | BadgePresenceProps) {
  const labelRef = useRef<HTMLSpanElement>(null);
  const { isCollapsed, watch } = useBadgeCollapse(labelRef, overflow);
  const isStatus = variant === 'status';
  const role = isStatus && announce ? 'status' : undefined;
  const { name, hiddenText } = resolveLabelName({
    role,
    ariaLabel,
    ariaHidden: rest['aria-hidden'],
  });
  const data = {
    variant,
    tone,
    size,
    bare,
    mutedDot: isStatus && mutedDot,
    pending: isStatus && isPending,
    status,
    collapsed: isCollapsed,
    overflow,
  };
  return (
    <span {...rest} {...hooks.root({ className, data })} role={role} aria-label={name}>
      {isStatus ? <span {...hooks.slot('dot')} aria-hidden="true" /> : null}
      {renderLabelIcon(startIcon, 'start-icon')}
      <BadgeLabel ref={labelRef} overflow={overflow} isHidden={hiddenText !== undefined}>
        {isEmptyNode(children) && status ? <PresenceWord status={status} /> : children}
      </BadgeLabel>
      {renderLabelIcon(endIcon, 'end-icon')}
      {hiddenText === undefined ? null : <AccessibleLabel>{hiddenText}</AccessibleLabel>}
      {watch}
    </span>
  );
}

/**
 * A compact, non-interactive value a reader scans: a tag, a type, a state or a count.
 * Pass `children` for a label, `count` for a formatted number, or `variant="dot"` for a marker.
 */
export function Badge(props: BadgeProps) {
  if (isCountBadge(props)) return <CountBadge {...props} />;
  if (isDotBadge(props)) return <DotBadge {...props} />;
  return <LabelBadge {...props} />;
}
