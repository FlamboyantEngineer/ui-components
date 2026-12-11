'use client';

import { useContext } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import {
  ChevronDownGlyph,
  ChevronLeftGlyph,
  ChevronRightGlyph,
  type GlyphComponent,
} from '../../core/glyphs.js';
import { createHooks, mergeClassNames } from '../../core/hooks.js';
import type { BaseProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { DisclosureStateContext, useLocale } from '../../primitives/index.js';
import { Button, type ButtonProps } from '../button/button.js';
import { hasIcon, type IconSource } from '../icon/icon.js';

export interface ExpandToggleProps
  extends
    Pick<
      ButtonProps,
      | 'isDisabled'
      | 'isPending'
      | 'pendingLabel'
      | 'excludeFromTabOrder'
      | 'aria-controls'
      | 'ref'
      | 'tooltip'
      | 'onKeyDown'
      | 'render'
    >,
    BaseProps {
  /** Whether the controlled region is expanded (controlled). */
  isExpanded?: boolean | undefined;
  /** Initial expanded state (uncontrolled). */
  defaultExpanded?: boolean | undefined;
  /** Called with the requested expanded state when the toggle is pressed. */
  onExpandedChange?: ((isExpanded: boolean) => void) | undefined;
  /**
   * Whether there is anything to expand. Without it the toggle renders an empty, hidden box of the
   * same size, so labels beside it stay aligned. Defaults to `true`.
   */
  isExpandable?: boolean | undefined;
  /** A constant accessible name. Defaults to the provider's `expand` or `collapse` string, by state. */
  label?: string | undefined;
  /**
   * A decorative icon drawn in place of the chevron, as a narrow collapsed panel shows what it
   * holds. The toggle keeps its name and `aria-expanded`. Defaults to the chevron.
   */
  icon?: IconSource;
  /** Box size. Defaults to `sm`. */
  size?: ButtonProps['size'];
}

const hooks = createHooks('expand-toggle');

/** The chevron of a disclosure: down while expanded, else pointing to the inline end. */
export function useExpandGlyph(isExpanded: boolean): GlyphComponent {
  const { direction } = useLocale();
  if (isExpanded) return ChevronDownGlyph;
  return direction === 'rtl' ? ChevronLeftGlyph : ChevronRightGlyph;
}

/**
 * A chevron button that expands and collapses a row or region. It points to the inline end while
 * collapsed and down while expanded, and its presses never reach the row around it. Inside a React
 * Aria `Disclosure` it is the disclosure's trigger, wired to its panel.
 */
export function ExpandToggle({
  isExpanded,
  defaultExpanded = false,
  onExpandedChange,
  isExpandable = true,
  label,
  icon,
  size = 'sm',
  className,
  ...rest
}: ExpandToggleProps) {
  const strings = useText(commonStrings);
  // A disclosure owns the state, the panel's id and the press that toggles it.
  const disclosure = useContext(DisclosureStateContext);
  const [own, setOwn] = useControllableState(isExpanded, defaultExpanded, onExpandedChange);
  const expanded = disclosure ? disclosure.isExpanded : own;
  const glyph = useExpandGlyph(expanded);
  const toggleProps = disclosure
    ? { slot: 'trigger', onPress: () => onExpandedChange?.(!expanded) }
    : { 'aria-expanded': expanded, onPress: () => setOwn(!own) };

  if (!isExpandable) {
    return (
      <span
        {...hooks.root({ className, props: rest, data: { size, leaf: true } })}
        id={rest.id}
        aria-hidden="true"
      />
    );
  }

  return (
    <Button
      {...rest}
      data-expanded={expanded || undefined}
      className={mergeClassNames(hooks.className, className)}
      icon={hasIcon(icon) ? icon : glyph}
      label={label ?? (expanded ? strings.collapse : strings.expand)}
      size={size}
      {...toggleProps}
    />
  );
}
