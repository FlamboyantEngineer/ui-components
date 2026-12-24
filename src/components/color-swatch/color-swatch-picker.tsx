'use client';

import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps } from '../../core/events.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps, Size } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import {
  type Color,
  ColorSwatchPickerContext,
  ListBox,
  ListBoxItem,
  parseColor,
  useLocale,
} from '../../primitives/index.js';
import { readSingleKey } from '../../utils/read-single-key.js';
import { useScopedDisabled, useScopedReadOnly } from '../field/field.js';
import { ColorSwatch, isSwatchColor } from './color-swatch.js';

/** How the swatches are laid out: a grid (the arrow keys move in two dimensions) or a stack. */
export type ColorSwatchPickerLayout = 'grid' | 'stack';

export interface ColorSwatchPickerProps
  extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps {
  /**
   * The picked color, as a hex, `rgb()`, `hsl()` or `hsb()` string (controlled); `null` picks
   * nothing, as unreadable text does.
   */
  value?: string | null | undefined;
  /** The color picked at first, when uncontrolled. Nothing is picked without it. */
  defaultValue?: string | null | undefined;
  /** Called with the picked item's `color`, as the item gives it. */
  onChange?: ((color: string) => void) | undefined;
  /** Defaults to `grid`. */
  layout?: ColorSwatchPickerLayout | undefined;
  /** The size of every swatch in the list. Defaults to `md`. */
  size?: Size | undefined;
  /** The `ColorSwatchPickerItem` choices. */
  children: ReactNode;
}

export interface ColorSwatchPickerItemProps
  extends RefProps<HTMLDivElement>, Omit<BaseProps, 'id'> {
  /**
   * The color, as a hex, `rgb()`, `hsl()` or `hsb()` string; it is also what `onChange` receives.
   * An item whose color is in another notation is left out.
   */
  color: string;
  /** Names the color instead of its name in the locale. */
  colorName?: string | undefined;
  /** Keeps the swatch listed but not pickable. */
  isDisabled?: boolean | undefined;
}

const hooks = createHooks('color-swatch-picker', ['item']);

/** What the items tell their picker: their size, and where to list their color text by key. */
interface PickerItems {
  size: Size;
  register: (key: string, color: string) => () => void;
}

const PickerItemsContext = createContext<PickerItems>({ size: 'md', register: () => () => {} });

/** The canonical form of a color, which compares colors whatever their spelling. */
function toColorKey(color: string | null): string | null {
  return isSwatchColor(color) ? parseColor(color).toString('hexa') : null;
}

/** The value and change handler a surrounding React Aria color picker gives its swatches. */
function useSurroundingPicker() {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React Aria's swatch picker context carries the picker's value and change handler
  const context = useContext(ColorSwatchPickerContext) as {
    value?: Color | string;
    onChange?: (color: Color) => void;
  } | null;
  const value = context?.value;
  return {
    value: typeof value === 'object' ? value.toString('hexa') : value,
    onChange: context?.onChange,
  };
}

/**
 * Each item's color text by its own key. Items are told apart by identity, not color, so equal
 * colors in different spellings (or the same spelling twice) are separate options.
 */
function useItemColors() {
  const [colors, setColors] = useState<ReadonlyMap<string, string>>(new Map());
  const register = useMemo(
    () => (key: string, color: string) => {
      setColors((current) => new Map(current).set(key, color));
      return () =>
        setColors((current) => {
          const next = new Map(current);
          next.delete(key);
          return next;
        });
    },
    [],
  );
  return { colors, register };
}

/**
 * A list of color swatches to choose one from: a single-selection listbox whose arrow keys move
 * between swatches and whose Enter or Space picks one. Every item of the picked color shows as
 * picked, whatever its spelling.
 */
export function ColorSwatchPicker({
  size = 'md',
  layout = 'grid',
  className,
  children,
  value,
  defaultValue,
  onChange,
  ...rest
}: ColorSwatchPickerProps) {
  const strings = useText(commonStrings, fieldStrings);
  const surrounding = useSurroundingPicker();
  const isReadOnly = useScopedReadOnly(undefined);
  const [picked, setPicked] = useControllableState<string | null>(
    value !== undefined ? value : surrounding.value,
    defaultValue ?? null,
    (color) => {
      if (color === null) return;
      onChange?.(color);
      surrounding.onChange?.(parseColor(color));
    },
  );
  const { colors, register } = useItemColors();
  const pickedKey = toColorKey(picked);
  const selectedKeys = [...colors].filter(([, color]) => toColorKey(color) === pickedKey);
  const items = useMemo(() => ({ size, register }), [size, register]);
  return (
    <ListBox
      {...rest}
      {...hooks.root({ className, props: rest, data: { size, readonly: isReadOnly } })}
      aria-label={
        rest['aria-label'] ?? (rest['aria-labelledby'] ? undefined : strings.colorSwatches)
      }
      layout={layout}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={selectedKeys.map(([key]) => key)}
      onSelectionChange={(keys) => {
        const key = readSingleKey(keys);
        const color = key === undefined ? undefined : colors.get(String(key));
        if (color !== undefined && !isReadOnly) setPicked(color);
      }}
    >
      <PickerItemsContext value={items}>{children}</PickerItemsContext>
    </ListBox>
  );
}

/** One choice of a `ColorSwatchPicker`: an option drawing its color as a `ColorSwatch`. */
export function ColorSwatchPickerItem({
  color,
  colorName,
  className,
  ...rest
}: ColorSwatchPickerItemProps) {
  const { size, register } = useContext(PickerItemsContext);
  const { locale } = useLocale();
  const key = useId();
  const isDisabled = useScopedDisabled(rest.isDisabled);
  const isShown = isSwatchColor(color);
  useLayoutEffect(
    () => (isShown ? register(key, color) : undefined),
    [register, key, color, isShown],
  );
  if (!isShown) return null;
  return (
    <ListBoxItem
      {...rest}
      isDisabled={isDisabled}
      {...hooks.slot('item', undefined, className)}
      id={key}
      textValue={colorName ?? parseColor(color).getColorName(locale)}
    >
      <ColorSwatch color={color} colorName={colorName} size={size} />
    </ListBoxItem>
  );
}
