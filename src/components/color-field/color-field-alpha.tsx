'use client';

import { useContext } from 'react';
import {
  type Color,
  ColorPickerStateContext,
  ColorSwatch,
  parseColor,
  Slider,
  SliderThumb,
  SliderTrack,
  useLocale,
  useNumberFormatter,
} from '../../primitives/index.js';
import { clamp } from '../../utils/clamp.js';
import { colorFieldHooks as hooks } from './color-field-hooks.js';

/** Displays and edits opacity as a byte or as a normalized number with two decimal places. */
export type ColorFieldAlphaScale = 'byte' | 'normalized';

const units = {
  byte: { maxValue: 255, step: 1, formatOptions: { maximumFractionDigits: 0 } },
  normalized: {
    maxValue: 1,
    step: 0.01,
    formatOptions: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  },
};

function displayAlpha(color: Color, scale: ColorFieldAlphaScale): number {
  const alpha = color.getChannelValue('alpha');
  return scale === 'byte' ? Math.round(alpha * 255) : Math.round(alpha * 100) / 100;
}

/** The separate display leaves the color itself valid CSS, including in the typeable field. */
export function AlphaValue({
  color,
  scale,
  id,
}: {
  color: string;
  scale: ColorFieldAlphaScale;
  id?: string | undefined;
}) {
  const { locale } = useLocale();
  const format = useNumberFormatter(units[scale].formatOptions);
  const parsed = parseColor(color);
  const value = format.format(displayAlpha(parsed, scale));
  return (
    <span {...hooks.slot('alpha-value')} id={id}>
      {parsed.getChannelName('alpha', locale)}: {value}
      {scale === 'byte' ? '/' + format.format(255) : ''}
    </span>
  );
}

/** Both controls use the same rounding for presentation. Only an edit writes an alpha. */
export function useAlphaControl(scale: ColorFieldAlphaScale) {
  const picker = useContext(ColorPickerStateContext);
  const { locale } = useLocale();
  const { maxValue, step, formatOptions } = units[scale];
  const value = picker ? displayAlpha(picker.color, scale) : 0;
  const setValue = (next: number) => {
    if (picker && Number.isFinite(next) && next !== value) {
      picker.setColor(picker.color.withChannelValue('alpha', clamp(next, 0, maxValue) / maxValue));
    }
  };
  return {
    name: picker?.color.getChannelName('alpha', locale) ?? 'alpha',
    props: { value, minValue: 0, maxValue, step, formatOptions, onChange: setValue },
  };
}

/** A numeric slider uses the scale for both its accessible range and pointer and keyboard steps. */
export function AlphaSlider({ scale }: { scale: ColorFieldAlphaScale }) {
  const { name, props } = useAlphaControl(scale);
  const picker = useContext(ColorPickerStateContext);
  const opaque = picker?.color.withChannelValue('alpha', 1);
  return (
    <Slider {...props} {...hooks.slot('slider', { channel: 'alpha' })} aria-label={name}>
      <SliderTrack {...hooks.slot('track')}>
        <ColorSwatch {...hooks.slot('alpha-fill')} color={opaque} aria-hidden="true" />
        <SliderThumb {...hooks.slot('thumb')}>
          <ColorSwatch {...hooks.slot('alpha-fill')} color={opaque} aria-hidden="true" />
        </SliderThumb>
      </SliderTrack>
    </Slider>
  );
}
