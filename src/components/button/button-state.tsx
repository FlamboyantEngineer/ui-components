'use client';

import type { JSX, ReactElement, Ref } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type {
  AriaLabellingProps,
  FocusEventProps,
  HoverEventProps,
  KeyboardEventProps,
  PressEvent,
  PressEventProps,
} from '../../core/events.js';
import type { InteractionState, NativeProps, RefProps } from '../../core/props.js';
import { ButtonContext, useSlottedContext } from '../../primitives/index.js';
import { mergeSafeRel } from '../../utils/merge-safe-rel.js';
import { omitUndefined } from '../../utils/omit-undefined.js';
import { passPrimaryActionKey } from '../../utils/primary-action-keys.js';
import type { ElementRender } from '../../utils/render-element.js';
import { renderLinkElement } from '../link/link.js';
import {
  formatAriaKeyShortcuts,
  type ShortcutChord,
  type ShortcutPlatform,
} from '../shortcut/shortcut.js';
import { toDisabledPressProps } from './disabled-press.js';

/** The states a button passes to `render` with the `<button>`'s props. */
export interface ButtonRenderState extends InteractionState {
  /** The button is pending and refuses presses. */
  isPending: boolean;
}

/** ARIA attributes a button passes through to its element. */
type ButtonAriaAttributes = Pick<
  NativeProps<'button'>,
  | 'role'
  | 'aria-checked'
  | 'aria-selected'
  | 'aria-pressed'
  | 'aria-haspopup'
  | 'aria-expanded'
  | 'aria-controls'
  | 'aria-current'
>;

/** Options that only a command can honour. */
export interface ButtonCommandOptions extends Omit<ButtonAriaAttributes, 'aria-current'> {
  /** The native button type. Defaults to `button`. */
  type?: 'button' | 'submit' | 'reset' | undefined;
  /** Keep a disabled button focusable, with `aria-disabled="true"`, refusing activation. */
  focusableWhenDisabled?: boolean | undefined;
  /**
   * Shows a busy indicator and refuses presses, keeping focus. Button keeps its icons and label
   * under the indicator; Icon Button shows it in place of its icon.
   */
  isPending?: boolean | undefined;
  /** Names the busy indicator while pending. Defaults to the provider's `loading` string. */
  pendingLabel?: string | undefined;
  /** The current choice: `data-selected`, and `aria-pressed` unless the caller states toggle semantics. */
  isSelected?: boolean | undefined;
  /** The initial state of a toggle button, which a press then flips. Makes the button a toggle. */
  defaultSelected?: boolean | undefined;
  /** Receives a toggle button's new state on every press. Makes the button a toggle. */
  onChange?: ((isSelected: boolean) => void) | undefined;
  /** Keeps focus where it is when the button is pressed, for buttons inside a field. */
  preventFocusOnPress?: boolean | undefined;
  /** Leaves the button out of the Tab order while keeping it pressable. */
  excludeFromTabOrder?: boolean | undefined;
  /**
   * The part of an enclosing library component the button fills, such as a calendar's `previous`;
   * `null` keeps the button out of any part.
   */
  slot?: string | null | undefined;
  /** Replaces the `<button>` with the caller's own, given its props and the button's state. */
  render?: ElementRender<'button', ButtonRenderState> | undefined;
}

/** The states, handlers and link mode of a Button. */
export interface ButtonStateProps
  extends
    Omit<PressEventProps, 'onPress'>,
    HoverEventProps,
    FocusEventProps,
    KeyboardEventProps,
    AriaLabellingProps,
    ButtonCommandOptions,
    Pick<ButtonAriaAttributes, 'aria-current'>,
    RefProps<HTMLButtonElement | HTMLAnchorElement | HTMLSpanElement> {
  /** Reports a press. A command waits for a returned promise. A link navigates immediately. */
  // oxlint-disable-next-line quality/no-unknown-returns -- a press handler may return anything; a returned promise is awaited for the pending state and its value unread
  onPress?: ((event: PressEvent) => unknown) | undefined;
  /** Refuses interaction: the native `disabled` attribute, or `aria-disabled` with `focusableWhenDisabled`. */
  isDisabled?: boolean | undefined;
  /** Focuses the button when it mounts. */
  autoFocus?: boolean | undefined;
  /** Hides the button with the native `hidden` attribute, as a scroll button at an edge is. */
  hidden?: boolean | undefined;
  /**
   * A keyboard chord that runs the same command, such as `Ctrl+S`: drawn after the hint in the
   * tooltip and published as `aria-keyshortcuts`. The button never listens for it.
   */
  shortcut?: ShortcutChord | undefined;
  /**
   * Makes the button a link to this URL, drawn through the provider's link renderer. `render`,
   * `type`, the pending and selected states and `focusableWhenDisabled` apply to a `<button>` only.
   */
  href?: string | undefined;
  /** A link button's target. A target that opens a new browsing context (`_blank` or a window name) adds `noopener` and `noreferrer` to `rel`. */
  target?: NativeProps<'a'>['target'];
  /** A link button's relationship to its destination. */
  rel?: string | undefined;
}

interface ButtonStateOptions {
  /** The tooltip only repeats the accessible name, so it adds no description. */
  isTooltipName?: boolean | undefined;
  /** The notation of `aria-keyshortcuts`; `useDetectedPlatform()` so hydration matches the server. */
  platform?: ShortcutPlatform | undefined;
  /** An action runs or the caller's `isPending` holds, before or after the indicator shows. */
  isBusy?: boolean | undefined;
}

/** What a button hands its building block for a `<button>`. */
interface ButtonElementProps extends Omit<
  ButtonStateProps,
  | 'ref'
  | 'role'
  | 'aria-checked'
  | 'aria-selected'
  | 'isSelected'
  | 'defaultSelected'
  | 'onChange'
  | 'pendingLabel'
  | 'focusableWhenDisabled'
  | 'shortcut'
  | 'href'
  | 'target'
  | 'rel'
> {
  ref?: Ref<HTMLButtonElement> | undefined;
  'aria-disabled'?: boolean | undefined;
}

/** What a button with `href` hands its building block for the `<a>`. */
interface ButtonLinkElementProps
  extends
    PressEventProps,
    HoverEventProps,
    FocusEventProps,
    KeyboardEventProps,
    AriaLabellingProps,
    Pick<
      ButtonStateProps,
      'href' | 'target' | 'rel' | 'isDisabled' | 'autoFocus' | 'hidden' | 'aria-current'
    > {
  id?: string | undefined;
  /**
   * The `<a>`, or the `<span>` of a disabled link. The building block types its ref as the anchor
   * only, so the caller's wider ref is cast to it here.
   */
  ref?: Ref<HTMLAnchorElement> | undefined;
  /** Draws the `<a>`, or the `<span>` of a disabled link. */
  render: (props: AnchorDomProps | SpanDomProps) => ReactElement;
}

/** Attributes the building block's button does not forward, applied through its `render` hook. */
type PassThroughAttributes = Pick<
  NativeProps<'button'>,
  'role' | 'aria-checked' | 'aria-selected' | 'aria-keyshortcuts'
>;

type ButtonDomProps = JSX.IntrinsicElements['button'];
type AnchorDomProps = JSX.IntrinsicElements['a'];
type SpanDomProps = JSX.IntrinsicElements['span'];

interface PassThrough {
  attributes: PassThroughAttributes;
  focusableDisabled: boolean;
  /** An action runs or pending holds: every activation is refused, as when focusable disabled. */
  isBusy: boolean | undefined;
  /** Replaces the tooltip's description, `undefined` removing it, when set. */
  describedBy?: { value: string | undefined } | undefined;
  render: ButtonStateProps['render'];
}

/** A chord's `aria-keyshortcuts` value, or `undefined` without a chord or for an empty key. */
export function toKeyShortcuts(
  shortcut: ShortcutChord | undefined,
  platform?: ShortcutPlatform,
): string | undefined {
  return shortcut ? formatAriaKeyShortcuts(shortcut, platform) || undefined : undefined;
}

/** Handlers a refusing button keeps, so focus, hover and their tooltips still work. */
const keptHandler =
  /Focus|Blur|Hover|Pointer(Enter|Leave|Over|Out|Move)|Mouse(Enter|Leave|Over|Out)/;

/**
 * A `<button>`'s props without the handlers that activate it: presses, clicks and keys, whether
 * the button's own or merged in from a trigger's context such as a menu's. A dialog around it still
 * learns which modified Enter came through here, and stops the browser's own click for it.
 */
function withoutActivation(props: ButtonDomProps): ButtonDomProps {
  const kept = Object.entries(props).filter(
    ([key]) => !key.startsWith('on') || keptHandler.test(key),
  );
  return { ...Object.fromEntries(kept), onKeyDown: passPrimaryActionKey };
}

/**
 * Applies what the building block's button does not forward (a `role` and its states), the
 * disabled state of a focusable disabled button, the removal of every activation handler while the
 * button refuses activation, and a removed tooltip description through its `render` hook, handing
 * the result to the caller's `render` when there is one.
 */
function renderPassThrough({
  attributes,
  focusableDisabled,
  isBusy,
  describedBy,
  render,
}: PassThrough): Pick<ButtonElementProps, 'render'> {
  const isBlocked = focusableDisabled || Boolean(isBusy);
  const extra: PassThroughAttributes & {
    'data-disabled'?: string;
    'aria-describedby'?: string | undefined;
  } = omitUndefined(attributes);
  if (focusableDisabled) extra['data-disabled'] = 'true';
  if (describedBy) extra['aria-describedby'] = describedBy.value;
  if (!isBlocked && Object.keys(extra).length === 0) return render ? { render } : {};
  return {
    render: (props, state) => {
      const allowed = isBlocked ? withoutActivation(props) : props;
      const merged = { ...allowed, ...extra } as ButtonDomProps;
      const shown = focusableDisabled ? { ...state, isDisabled: true } : state;
      return render ? render(merged, shown) : <button type="button" {...merged} />;
    },
  };
}

/** The props that only Button reads, which the building block's button never takes. */
function omitOwnProps({
  pendingLabel: _pendingLabel,
  defaultSelected: _defaultSelected,
  onChange: _onChange,
  href: _href,
  target: _target,
  rel: _rel,
  ...rest
}: ButtonStateProps) {
  return rest;
}

/** Whether the caller states toggle semantics itself, so `isSelected` adds no `aria-pressed`. */
function statesToggle(
  props: Pick<ButtonStateProps, 'role' | 'aria-checked' | 'aria-pressed'>,
): boolean {
  return (
    props['aria-pressed'] !== undefined ||
    props['aria-checked'] !== undefined ||
    props.role !== undefined
  );
}

/**
 * Whether the button is disabled: its own `isDisabled`, or else the disabled state a component
 * around it supplies to its slot (a disabled `Disclosure`'s trigger), so leaving the prop out never
 * enables a control its parent disabled. `slot={null}` opts out of the parent's state.
 */
export function useInheritedDisabled({
  isDisabled,
  slot,
}: Pick<ButtonStateProps, 'isDisabled' | 'slot'>) {
  const inherited = useSlottedContext(ButtonContext, slot);
  return isDisabled ?? inherited?.isDisabled ?? false;
}

/**
 * Building-block button props for Button states: a focusable disabled button stays in the focus
 * order but refuses every activation, its trigger's included, and never submits; a busy button
 * refuses activation from the moment it is busy, ahead of the pending indicator; `isSelected` adds
 * `aria-pressed` unless the caller states toggle semantics with `aria-pressed`, `aria-checked` or a
 * `role`. A `shortcut` becomes `aria-keyshortcuts`.
 */
export function toAriaButtonProps(
  props: ButtonStateProps,
  { isTooltipName = false, platform, isBusy }: ButtonStateOptions = {},
): ButtonElementProps {
  const {
    isSelected = false,
    isDisabled = false,
    focusableWhenDisabled = false,
    type = 'button',
    onPress,
    shortcut,
    role,
    render,
    ref,
    'aria-checked': ariaChecked,
    'aria-selected': ariaSelected,
    ...rest
  } = omitOwnProps(props);
  const focusableDisabled = isDisabled && focusableWhenDisabled;
  const nativeDisabled = isDisabled && !focusableWhenDisabled;
  const elementProps: ButtonElementProps = {
    ...rest,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the ref accepts each element the root may render, and this branch renders this one.
    ref: ref as Ref<HTMLButtonElement> | undefined,
    type: focusableDisabled ? 'button' : type,
    isDisabled: nativeDisabled,
    onPress: focusableDisabled ? undefined : onPress,
    ...toDisabledPressProps(nativeDisabled),
    ...renderPassThrough({
      attributes: {
        role,
        'aria-checked': ariaChecked,
        'aria-selected': ariaSelected,
        'aria-keyshortcuts': toKeyShortcuts(shortcut, platform),
      },
      focusableDisabled,
      isBusy,
      describedBy: isTooltipName ? { value: rest['aria-describedby'] } : undefined,
      render,
    }),
  };
  if (isSelected && !statesToggle(props)) elementProps['aria-pressed'] = true;
  if (focusableDisabled) elementProps['aria-disabled'] = true;
  return elementProps;
}

/**
 * The selected state and press handler of a button. With `defaultSelected` or `onChange` it is a
 * toggle: a press flips the state (held here unless `isSelected` controls it) and reports it, and
 * it states `aria-pressed` unless the caller states toggle semantics. Otherwise `isSelected` only
 * shows the state.
 */
export function useButtonSelection(
  props: Pick<
    ButtonStateProps,
    | 'isSelected'
    | 'defaultSelected'
    | 'onChange'
    | 'onPress'
    | 'role'
    | 'aria-checked'
    | 'aria-pressed'
  >,
): Pick<ButtonStateProps, 'isSelected' | 'onPress' | 'aria-pressed'> {
  const { isSelected, defaultSelected, onChange, onPress, 'aria-pressed': ariaPressed } = props;
  const isToggle = defaultSelected !== undefined || onChange !== undefined;
  const [selected, setSelected] = useControllableState(
    isSelected,
    defaultSelected ?? false,
    onChange,
  );
  if (!isToggle) return { isSelected, onPress, 'aria-pressed': ariaPressed };
  return {
    isSelected: selected,
    'aria-pressed': statesToggle(props) ? ariaPressed : selected,
    onPress: (event: PressEvent) => {
      const result = onPress?.(event);
      setSelected(!selected);
      return result;
    },
  };
}

/**
 * The props that apply to a `<button>` only, which a link button never hands its building block:
 * the native type, the pending and selected states, the button's own focus options and its
 * button-only roles and states.
 */
function omitButtonOnlyProps({
  type: _type,
  isPending: _isPending,
  pendingLabel: _pendingLabel,
  isSelected: _isSelected,
  defaultSelected: _defaultSelected,
  onChange: _onChange,
  focusableWhenDisabled: _focusableWhenDisabled,
  preventFocusOnPress: _preventFocusOnPress,
  excludeFromTabOrder: _excludeFromTabOrder,
  slot: _slot,
  render: _render,
  role: _role,
  'aria-checked': _ariaChecked,
  'aria-selected': _ariaSelected,
  'aria-pressed': _ariaPressed,
  'aria-haspopup': _ariaHaspopup,
  'aria-expanded': _ariaExpanded,
  'aria-controls': _ariaControls,
  ...rest
}: ButtonStateProps) {
  return rest;
}

/**
 * Building-block link props for a button with `href`: everything a link takes (press, hover, focus
 * and key handlers, labelling, `id`, `autoFocus`, `hidden`), with a safe `rel` for a new tab.
 */
export function toAriaLinkProps(
  props: ButtonStateProps & { id?: string | undefined },
  { isTooltipName = false, platform }: ButtonStateOptions = {},
): ButtonLinkElementProps {
  const { shortcut, ref, target, rel, ...rest } = omitButtonOnlyProps(props);
  const extra: Pick<AnchorDomProps, 'aria-keyshortcuts' | 'aria-describedby'> = {
    'aria-keyshortcuts': toKeyShortcuts(shortcut, platform),
  };
  if (isTooltipName) extra['aria-describedby'] = rest['aria-describedby'];
  return {
    ...rest,
    target,
    rel: mergeSafeRel(target, rel),
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the ref accepts each element the root may render, and this branch renders this one.
    ref: ref as Ref<HTMLAnchorElement> | undefined,
    // The building block draws a `<span>` without `href`; its props fit an anchor's.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- without href the building block draws a span whose props all fit an anchor
    render: (element) => renderLinkElement({ ...(element as AnchorDomProps), ...extra }),
  };
}
