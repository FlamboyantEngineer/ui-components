'use client';

import { ThemeDarkGlyph, ThemeLightGlyph, ThemeSystemGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';

/** A personal appearance: always light, always dark, or following the system. */
export type AppearanceMode = 'light' | 'dark' | 'system';

export interface DockPanelUserAppearanceProps extends BaseProps, RefProps<HTMLSpanElement> {
  /** The selected mode. */
  value: AppearanceMode;
  /** Receives the mode a button selects. */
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

const hooks = createHooks('dock-panel-user-appearance', ['label', 'modes', 'mode']);

/**
 * The appearance row of a `DockPanelUserMenu`, used as a `MenuSection` title: its label, then a
 * group of three icon buttons (light, dark, system), the selected one pressed.
 */
export function DockPanelUserAppearance({
  value,
  onChange,
  label,
  isDisabled = false,
  className,
  ref,
  ...rest
}: DockPanelUserAppearanceProps) {
  const strings = useText(commonStrings);
  return (
    <span {...hooks.root({ className, props: rest })} ref={ref}>
      <span {...hooks.slot('label')}>{label ?? strings.appearance}</span>
      <span {...hooks.slot('modes')} role="group" aria-label={strings.appearanceModes}>
        {modes.map(({ mode, icon }) => (
          <Button
            key={mode}
            className={hooks.slotClass('mode')}
            data-mode={mode}
            icon={icon}
            label={strings.appearanceMode(mode)}
            tooltip={strings.appearanceModeName(mode)}
            size="sm"
            isSelected={value === mode}
            isDisabled={isDisabled}
            onPress={() => onChange(mode)}
          />
        ))}
      </span>
    </span>
  );
}
