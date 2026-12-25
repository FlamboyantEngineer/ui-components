'use client';

import { type KeyboardEvent, memo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type {
  BaseProps,
  ControlSize,
  Key,
  Orientation,
  RefProps,
  ValueSelectionModeProps,
} from '../../core/props.js';
import { ToggleButtonGroup } from '../../primitives/index.js';
import { getComposedActiveElement } from '../../utils/composed-focus.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { mergeProps } from '../../utils/merge-props.js';
import type { ElementRender } from '../../utils/render-element.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useIndicatorRelease } from '../../utils/use-indicator-release.js';
import { useNativeReset } from '../../utils/use-native-reset.js';
import type { BadgeCountVariant } from '../badge/badge.js';
import { FieldFormValue, useScopedLock } from '../field/field.js';
import type { IconSource } from '../icon/icon.js';
import {
  type ChoiceSelection,
  type SegmentedChoiceSelectionMode,
  type SegmentedChoiceValue,
  useChoiceSelection,
} from './choice-selection.js';
import type { PendingChangeHandler } from './pending-change.js';
import { Segment } from './segment.js';
import { segmentedChoiceHooks as hooks } from './segmented-choice-hooks.js';
import { useSegmentIcons } from './use-icon-fallback.js';

export type { SegmentedChoiceSelectionMode, SegmentedChoiceValue } from './choice-selection.js';

/** `equal` divides the available width evenly; `content` sizes each segment to its label. */
export type SegmentedChoiceSizing = 'equal' | 'content';

/** `default` draws segments on one shared frame; `outline` gives each segment its own border. */
export type SegmentedChoiceVariant = 'default' | 'outline';

/** `joined` sets the segments edge to edge; `spaced` a small gap apart (shadcn/ui's `spacing`). */
export type SegmentedChoiceSpacing = 'joined' | 'spaced';

export interface SegmentedChoiceOption<K extends Key = Key> {
  /** The stored value, as a picker option's `id`. Submitted with a form as text. */
  id: K;
  /** The segment's text and accessible name. */
  label: string;
  /** A decorative icon before the label, or the whole segment with `iconOnly`. */
  icon?: IconSource;
  /** A count after the label, also read in the segment's name. Zero is optional; negative and non-finite values show nothing. */
  count?: number | null | undefined;
  /** This option's cap, overriding `countMax`. */
  countMax?: number | undefined;
  isDisabled?: boolean | undefined;
}

/** The states a segmented choice passes to `render` with its root's props. */
export interface SegmentedChoiceRenderState {
  /** How the segments are laid out. */
  orientation: Orientation;
  /** The whole group is disabled. */
  isDisabled: boolean;
}

interface SegmentedChoiceOptions<M extends SegmentedChoiceSelectionMode, K extends Key>
  extends BaseProps, AriaLabellingProps, RefProps<HTMLDivElement> {
  /** The segments, in order. */
  options: readonly SegmentedChoiceOption<K>[];
  /** The value in effect (controlled): one value or `null`, or a list with `multiple`. */
  value?: NoInfer<SegmentedChoiceValue<M, K>> | undefined;
  /** The initial value when uncontrolled. */
  defaultValue?: NoInfer<SegmentedChoiceValue<M, K>> | undefined;
  /**
   * Receives the new value: the picked value or `null`, or the pressed values in option order. A
   * returned promise keeps the choice pending until it settles; a rejection puts the value back.
   */
  onChange?: PendingChangeHandler<NoInfer<SegmentedChoiceValue<M, K>>> | undefined;
  /** Single selection: the value comes from elsewhere; picking its segment again commits it. */
  isInherited?: boolean | undefined;
  /** Single selection: picking the selected segment of an explicit value clears it to `null`. */
  isClearable?: boolean | undefined;
  /** Segments stay focusable but picking does nothing. Defaults to the read-only container around them. */
  isReadOnly?: boolean | undefined;
  /** Marks the group invalid. */
  isInvalid?: boolean | undefined;
  /** Disables every segment. */
  isDisabled?: boolean | undefined;
  /** Lays the segments out in a row or a column. Defaults to `horizontal`. */
  orientation?: Orientation | undefined;
  /** Segment chrome. Defaults to `default`. */
  variant?: SegmentedChoiceVariant | undefined;
  /** Whether the segments touch. Defaults to `joined`. */
  spacing?: SegmentedChoiceSpacing | undefined;
  /** Segment block size. Defaults to `md`. */
  size?: ControlSize | undefined;
  /** How segments share the width. Defaults to `equal`. */
  sizing?: SegmentedChoiceSizing | undefined;
  /**
   * Each segment shows only its icon, named by its label, which its tooltip shows. `auto` does so
   * only while the labels do not fit the width the group's parent gives it, when every option has
   * an icon. Defaults to `false`.
   */
  iconOnly?: boolean | 'auto' | undefined;
  /** Option counts above this show as `<max>+`. Defaults to 99. */
  countMax?: number | undefined;
  /** Show zero counts. Defaults to `false`. */
  showZero?: boolean | undefined;
  /** Count appearance. Defaults to `subtle`. */
  countVariant?: BadgeCountVariant | undefined;
  /** Submits the value with a form under this name, one hidden input per selected value. */
  name?: string | undefined;
  /** The id of the native form the hidden inputs belong to, wherever the control sits. */
  form?: string | undefined;
  /** Replaces the root `<div>` with the caller's own, given its props and the group's state. */
  render?: ElementRender<'div', SegmentedChoiceRenderState> | undefined;
}

/** One choice by default, or independent toggles with `selectionMode="multiple"`. */
export type SegmentedChoiceProps<
  M extends SegmentedChoiceSelectionMode = 'single',
  K extends Key = Key,
> = {
  selectionMode?: M | undefined;
} & {
  [Mode in M]: SegmentedChoiceOptions<Mode, K> & ValueSelectionModeProps<Mode>;
}[M];

interface GroupState {
  /** The group is a `radiogroup`, the one group role that allows `aria-readonly`. */
  isSingle: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
  isPending: boolean;
  /** Picks the segment an arrow key moved focus to, as a radio group does. */
  onArrowPick: (id: Key) => void;
}

const arrowKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/**
 * The arrows across the group's axis, which the building block leaves alone: as in every radio
 * group they move too, Down and Right to the next segment, Up and Left to the previous one.
 */
const crossArrows = {
  horizontal: { ArrowDown: 1, ArrowUp: -1 },
  vertical: { ArrowRight: 1, ArrowLeft: -1 },
} as const satisfies Record<Orientation, Record<string, 1 | -1>>;

/** Moves focus to the enabled segment `step` away from the focused one, if there is one. */
function moveAcross(group: HTMLElement, focused: Element | null, step: 1 | -1) {
  const segments = [...group.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)')];
  const index = isHTMLElement(focused) ? segments.indexOf(focused) : -1;
  if (index !== -1) segments[index + step]?.focus();
}

/**
 * After the building block's own capture handler moves focus for an arrow key of its orientation,
 * or after this one moves it for an arrow across it, picks the segment that took focus, so one
 * choice behaves as every radio group does and no arrow scrolls the page.
 */
function pickOnArrow(
  onArrowPick: (id: Key) => void,
  options: readonly SegmentedChoiceOption[],
  orientation: Orientation,
) {
  return (event: KeyboardEvent<HTMLDivElement>) => {
    if (!arrowKeys.has(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    const group = event.currentTarget;
    const across: Partial<Record<string, 1 | -1>> = crossArrows[orientation];
    const step = across[event.key];
    if (step !== undefined) {
      event.preventDefault();
      moveAcross(group, getComposedActiveElement(group), step);
    }
    const focused = getComposedActiveElement(group);
    // By place, as each option draws one segment: two ids may read the same in writing.
    const place = focused ? [...group.querySelectorAll('[role="radio"]')].indexOf(focused) : -1;
    const option = options[place];
    if (option) onArrowPick(option.id);
  };
}

/**
 * `aria-readonly`, `aria-invalid` and `aria-busy` on the group, which the building block does not
 * set, and arrow keys that pick in a single choice. A multiple-selection `toolbar` or `group`
 * allows no `aria-readonly`, so only a `radiogroup` states it.
 */
function renderGroupState(
  { isSingle, isReadOnly, isInvalid, isPending, onArrowPick }: GroupState,
  { render, options }: Pick<SegmentedChoiceProps, 'render' | 'options'>,
): Pick<SegmentedChoiceProps, 'render'> {
  const statesReadOnly = isSingle && isReadOnly;
  if (!isSingle && !isInvalid && !isPending) return render ? { render } : {};
  return {
    render: (props, state) => {
      const merged = mergeProps(
        {
          ...props,
          'aria-readonly': statesReadOnly || undefined,
          'aria-invalid': isInvalid || undefined,
          'aria-busy': isPending || undefined,
        },
        {
          onKeyDownCapture: isSingle
            ? pickOnArrow(onArrowPick, options, state.orientation)
            : undefined,
        },
      );
      return render ? render(merged, state) : <div {...merged} />;
    },
  };
}

/** The group's state, whose arrow pick replaces the selection unless the segment is picked. */
function toGroupState(
  selection: ChoiceSelection,
  { isReadOnly, isInvalid }: Pick<GroupState, 'isReadOnly' | 'isInvalid'>,
): GroupState {
  return {
    isSingle: selection.selectionMode === 'single',
    isReadOnly,
    isInvalid,
    isPending: selection.isPending,
    onArrowPick: (picked) => {
      if (!selection.selectedKeys.includes(picked)) selection.onSelectionChange(new Set([picked]));
    },
  };
}

/**
 * The one segment Tab reaches in a single choice: the picked one, as in a radio group, while it is
 * enabled. Otherwise every segment stays in the tab order and Tab reaches the first.
 */
function findTabStop(
  { selectionMode, selectedKeys }: Pick<ChoiceSelection, 'selectionMode' | 'selectedKeys'>,
  options: readonly SegmentedChoiceOption[],
): Key | null {
  const [picked] = selectedKeys;
  if (selectionMode !== 'single' || picked === undefined) return null;
  const option = options.find((candidate) => candidate.id === picked);
  return option && !option.isDisabled ? picked : null;
}

const indicatorSelector = `.${hooks.slotClass('indicator')}`;

/** The selection props the building block takes from the choice selection. */
function toGroupSelection({
  selectedKeys,
  onSelectionChange,
  selectionMode,
}: Pick<ChoiceSelection, 'selectedKeys' | 'onSelectionChange' | 'selectionMode'>) {
  return { selectedKeys, onSelectionChange, selectionMode };
}

function SegmentedChoiceContent<
  M extends SegmentedChoiceSelectionMode = 'single',
  K extends Key = Key,
>({
  options,
  selectionMode,
  value,
  defaultValue,
  onChange,
  isInherited = false,
  isClearable = false,
  isInvalid = false,
  variant = 'default',
  spacing = 'joined',
  size = 'md',
  sizing = 'equal',
  iconOnly = false,
  countMax = 99,
  showZero = false,
  countVariant,
  name,
  form,
  render,
  className,
  ref,
  ...rest
}: SegmentedChoiceProps<M, K>) {
  const { isDisabled, isReadOnly } = useScopedLock(rest);
  const selection = useChoiceSelection<M, K>({
    options,
    selectionMode,
    value,
    defaultValue,
    onChange,
    isInherited,
    isClearable,
    isReadOnly,
  });
  const [group, setGroup] = useForwardedRef(ref);
  useIndicatorRelease(group, indicatorSelector);
  useNativeReset(group, selection.reset);
  const showsIcons = useSegmentIcons(group, iconOnly, options);
  const tabStop = findTabStop(selection, options);

  return (
    <ToggleButtonGroup
      {...rest}
      isDisabled={isDisabled}
      ref={setGroup}
      {...hooks.root({
        className,
        props: rest,
        data: {
          variant,
          spacing,
          size,
          sizing,
          selectionMode: selection.selectionMode,
          iconOnly: showsIcons,
          inherited: isInherited,
          readonly: isReadOnly,
          invalid: isInvalid,
          pending: selection.isPending,
        },
      })}
      {...toGroupSelection(selection)}
      {...renderGroupState(toGroupState(selection, { isReadOnly, isInvalid }), { render, options })}
    >
      {options.map((option) => (
        <Segment
          key={option.id}
          option={option}
          isOutOfTabOrder={tabStop !== null && option.id !== tabStop}
          {...{ size, countMax, showZero, countVariant, iconOnly: showsIcons }}
        />
      ))}
      <FieldFormValue {...{ name, form, isDisabled }} value={selection.selectedKeys.map(String)} />
    </ToggleButtonGroup>
  );
}

/**
 * One of a few mutually exclusive values, drawn as a run of segments, or with
 * `selectionMode="multiple"` a group of toggles that press independently. A selection indicator
 * slides between segments as the choice moves.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const SegmentedChoice = /* @__PURE__ */ memo(
  SegmentedChoiceContent,
) as typeof SegmentedChoiceContent;
