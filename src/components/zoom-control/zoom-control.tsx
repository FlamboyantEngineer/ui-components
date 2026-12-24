'use client';

import { ZoomControlBase, type ZoomControlProps } from './zoom-control-base.js';
import { ZoomPresetMenu } from './zoom-presets.js';

/**
 * Zoom out, a slider over the zoom levels, zoom in and the current percentage, in one named group,
 * with an optional preset menu and reset button. The wheel over the control steps the zoom.
 */
export function ZoomControl({ presets, onPresetAction, ...props }: ZoomControlProps) {
  return (
    <ZoomControlBase
      {...props}
      renderPresets={(menu) => (
        <ZoomPresetMenu {...menu} presets={presets} onPresetAction={onPresetAction} />
      )}
    />
  );
}

export { defaultZoomLevels, findNextZoomLevel } from '../../utils/zoom-levels.js';
export type { ZoomControlProps } from './zoom-control-base.js';
export { ZoomControlBase } from './zoom-control-base.js';
export type { ZoomPreset } from './zoom-presets.js';
