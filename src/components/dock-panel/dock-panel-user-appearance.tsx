'use client';

import { useState } from 'react';
import type { GlyphComponent } from '../../core/glyph-types.js';
import { ThemeDarkGlyph, ThemeLightGlyph, ThemeSystemGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Icon } from '../icon/icon.js';
import { MenuItem, MenuSection } from '../menu/menu.js';
import { AnchoredTooltip } from '../tooltip/tooltip.js';

/** A personal appearance: always light, always dark, or following the system. */
export type AppearanceMode = 'light' | 'dark' | 'system';

export interface DockPanelUserAppearanceProps extends Omit<BaseProps, 'id'>, RefProps<HTMLElement> {
  /** The selected mode. */
  value: AppearanceMode;
  /** Receives the mode the reader chooses. */
  onChange: (value: AppearanceMode) => void;
  /** The row's label. Defaults to the provider's `appearance` text. */
  label?: string | undefined;
  /** Refuses every mode. */
  isDisabled?: boolean | undefined;
}

const modes = [
  { mode: 'light', icon: ThemeLightGlyph },
  { mode: 'dark', icon: ThemeDarkGlyph },
  { mode: 'system', icon: ThemeSystemGlyph },
] as const;

/** The key of a mode's item among the menu's items, which the menu's `onAction` also receives. */
const toItemKey = (mode: AppearanceMode) => `appearance-${mode}`;

const hooks = createHooks('dock-panel-user-appearance', ['label', 'mode']);

/** A mode's icon, with its short name in a hint while the item is hovered or has keyboard focus. */
function ModeIcon({
  icon,
  name,
  isHinted,
}: {
  icon: GlyphComponent;
  name: string;
  isHinted: boolean;
}) {
  const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null);
  return (
    <>
      <span ref={setAnchor}>
        <Icon icon={icon} size="sm" />
      </span>
      <AnchoredTooltip isOpen={isHinted} anchor={anchor} content={name} relationship="none" />
    </>
  );
}

/**
 * The appearance row of a `DockPanelUserMenu`, a section among its menu's sections: the row's
 * label, then an item for each mode (light, dark, system), drawn as an icon, the selected one
 * checked. Choosing one keeps the menu open.
 */
export function DockPanelUserAppearance({
  value,
  onChange,
  label,
  isDisabled = false,
  className,
  ...rest
}: DockPanelUserAppearanceProps) {
  const strings = useText(commonStrings);
  const title = label ?? strings.appearance;
  return (
    <MenuSection
      {...rest}
      {...hooks.root({ className, props: rest })}
      title={title ? <span {...hooks.slot('label')}>{title}</span> : undefined}
      aria-label={title ? undefined : strings.appearanceModes}
      selectionMode="single"
      disallowEmptySelection
      shouldCloseOnSelect={false}
      selectedKeys={[toItemKey(value)]}
      onSelectionChange={(keys) => {
        const chosen = modes.find(({ mode }) => keys !== 'all' && keys.has(toItemKey(mode)));
        if (chosen) onChange(chosen.mode);
      }}
    >
      {modes.map(({ mode, icon }) => (
        <MenuItem
          key={mode}
          id={toItemKey(mode)}
          className={hooks.slotClass('mode')}
          data-mode={mode}
          aria-label={strings.appearanceMode(mode)}
          textValue={strings.appearanceModeName(mode)}
          isDisabled={isDisabled}
        >
          {({ isHovered, isFocusVisible }) => (
            <ModeIcon
              icon={icon}
              name={strings.appearanceModeName(mode)}
              isHinted={isHovered || isFocusVisible}
            />
          )}
        </MenuItem>
      ))}
    </MenuSection>
  );
}
