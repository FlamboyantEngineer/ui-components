'use client';

import { useText } from '../../core/provider.js';
import { dashboardStrings } from '../../core/strings/index.js';
import { ToggleButton } from '../../primitives/index.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import type { LiveControls } from './use-live-view.js';

/** The Live toggle: pressed while the view follows the newest sample; pressing it follows again. */
export function LiveToggle({ live }: { live: LiveControls }) {
  const s = useText(dashboardStrings);
  return (
    <ToggleButton
      className={hooks.slotClass('live-toggle')}
      isSelected={live.isFollowing}
      onChange={live.setFollowing}
    >
      {s.chartLive}
    </ToggleButton>
  );
}
