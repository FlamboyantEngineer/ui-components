'use client';

import { type CSSProperties, type ReactNode, useRef } from 'react';
import { CheckGlyph } from '../../core/glyphs.js';
import { type ComponentHooks, measuredProperty } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps, SelectableState } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import {
  ListBoxItem,
  parseColor,
  PopoverContext,
  useSlottedContext,
} from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import type { RemoteSearch } from '../../utils/use-remote-search.js';
import { Button } from '../button/button.js';
import { Icon, toIconProps } from '../icon/icon.js';
import { triggerWidthProperty, useLayerZIndex } from '../portal/portal.js';
import { Shortcut } from '../shortcut/shortcut.js';
import { TextMatch } from '../text-match/text-match.js';
import type { PickerOption } from './field-picker-items.js';
import { PickerOptionTooltip } from './field-picker-tooltip.js';

/** The search state a picker's empty list reports. */
type PickerSearchStatus = Pick<
  RemoteSearch<unknown>,
  'isLoading' | 'hasFailed' | 'isTooShort' | 'minSearchLength'
>;

/** The slots of an option's own content. */
type PickerOptionContentSlot =
  'option-icon' | 'option-swatch' | 'option-label' | 'option-description' | 'option-shortcut';

/** The slots of a picker's option rows. */
type PickerOptionSlot = 'option' | PickerOptionContentSlot | 'option-indicator';

interface PickerOptionRowProps extends Omit<BaseProps, 'id'>, RefProps<HTMLDivElement> {
  /** The row's collection key. */
  id: Key;
  option: PickerOption;
  /** The owning picker's hooks, which name the row's slots. */
  hooks: ComponentHooks<PickerOptionSlot>;
  /** Overrides the option's own disabled state, such as for an option that cannot be picked now. */
  isDisabled?: boolean | undefined;
  /** Marks the filter text in the label (inside a `TextMatchProvider`). */
  highlightMatches?: boolean | undefined;
  /** Draws content before the option's, such as a check mark. */
  renderLead?: ((state: SelectableState) => ReactNode) | undefined;
  /** Draws the option's content instead of its icon, label and description. */
  renderOption?: ((state: SelectableState) => ReactNode) | undefined;
  /** Draws a decorative check after the content while the option is selected. */
  hasIndicator?: boolean | undefined;
}

/**
 * The content of a picker's empty list: the search status while searching, after a failure or
 * while the text is too short, else the caller's empty state or the provider's `noResults`.
 */
export function usePickerEmptyContent(
  search: PickerSearchStatus | null,
  emptyState?: ReactNode,
): () => ReactNode {
  const strings = useText(commonStrings, fieldStrings);
  return () => {
    if (search?.isLoading) return strings.loading;
    if (search?.hasFailed) return strings.searchFailed;
    if (search?.isTooShort) return strings.typeToSearch(search.minSearchLength);
    return emptyState === undefined ? strings.noResults : emptyState;
  };
}

/**
 * A picker list popover's style: the building block's own (its placement), the field's width as
 * `--ui-trigger-width` and the `dropdown` layer's z-index.
 */
export function usePickerPopoverStyle(): CSSProperties {
  const zIndex = useLayerZIndex('dropdown');
  const context = useSlottedContext(PopoverContext);
  const contextStyle = typeof context?.style === 'object' ? context.style : {};
  return { ...contextStyle, ...triggerWidthProperty, zIndex };
}

/** `color` as the CSS color a swatch draws, or nothing for a color it cannot read. */
function toSwatchFill(color: string | undefined): string | undefined {
  if (!color) return undefined;
  try {
    return parseColor(color).toString('css');
  } catch {
    return undefined;
  }
}

/**
 * An option's decorative color swatch, drawn by the stylesheet from `--ui-option-swatch-color`;
 * the label names the color. Nothing without a color it can read.
 */
export function PickerSwatch({
  color,
  className,
}: {
  color: string | undefined;
  className: string;
}) {
  const fill = toSwatchFill(color);
  return fill === undefined ? null : (
    <span
      className={className}
      aria-hidden="true"
      style={measuredProperty('option-swatch-color', fill)}
    />
  );
}

/** An option's icon, label, description and shortcut, in the slots of the picker's `hooks`. */
export function PickerOptionContent({
  option,
  hooks,
  highlightMatches,
}: Pick<PickerOptionRowProps, 'highlightMatches'> & {
  option: Omit<PickerOption, 'tooltip'>;
  hooks: ComponentHooks<PickerOptionContentSlot>;
}) {
  return (
    <>
      {option.icon ? (
        <Icon {...toIconProps(option.icon)} className={hooks.slotClass('option-icon')} />
      ) : null}
      <PickerSwatch color={option.swatch} className={hooks.slotClass('option-swatch')} />
      <span {...hooks.slot('option-label')}>
        {highlightMatches ? <TextMatch>{option.label}</TextMatch> : option.label}
      </span>
      {isEmptyNode(option.description) ? null : (
        <>
          {/* The space keeps the label and the description apart in the option's name. */}{' '}
          <span {...hooks.slot('option-description')}>{option.description}</span>
        </>
      )}
      {option.shortcut === undefined ? null : (
        <>
          {' '}
          <Shortcut chord={option.shortcut} className={hooks.slotClass('option-shortcut')} />
        </>
      )}
    </>
  );
}

/**
 * What a picker's list says after its next page failed to load: that it did, and a retry button.
 * Its picker reads it out, through a live region that was there before.
 */
export function PickerLoadFailed({ onRetry }: { onRetry: () => void }) {
  const strings = useText(commonStrings, fieldStrings);
  return (
    <>
      <span>{strings.searchFailed}</span>
      <Button size="sm" variant="ghost" onPress={onRetry}>
        {strings.retry}
      </Button>
    </>
  );
}

/** A picker option's row in a React Aria listbox: its icon, label and description, or the caller's. */
export function PickerOptionRow({
  id,
  option,
  hooks,
  isDisabled,
  highlightMatches,
  renderLead,
  renderOption,
  hasIndicator = false,
  className,
  ref,
  ...rest
}: PickerOptionRowProps) {
  // The row, which an option's hint is positioned against. A ref, not state: this component renders
  // in the hidden tree React Aria reads its collection from, so setting state here as a row mounts
  // would build the collection of every option again.
  const rowRef = useRef<HTMLDivElement>(null);
  const itemRef = useMergedRefs(ref, rowRef);
  return (
    <ListBoxItem
      {...rest}
      ref={itemRef}
      id={id}
      textValue={option.label}
      isDisabled={isDisabled ?? option.isDisabled}
      {...hooks.slot('option', {}, className)}
    >
      {(item) => {
        const state: SelectableState = {
          isSelected: item.isSelected,
          isFocused: item.isFocused,
          isFocusVisible: item.isFocusVisible,
          isHovered: item.isHovered,
          isPressed: item.isPressed,
          isDisabled: item.isDisabled,
        };
        return (
          <>
            {renderLead?.(state)}
            {renderOption ? (
              renderOption(state)
            ) : (
              <PickerOptionContent
                option={option}
                hooks={hooks}
                highlightMatches={highlightMatches}
              />
            )}
            {hasIndicator && state.isSelected ? (
              <Glyph icon={CheckGlyph} className={hooks.slotClass('option-indicator')} />
            ) : null}
            {isEmptyNode(option.tooltip) ? null : (
              <PickerOptionTooltip rowRef={rowRef} content={option.tooltip} state={state} />
            )}
          </>
        );
      }}
    </ListBoxItem>
  );
}
