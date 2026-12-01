import type { Key } from '../../core/props.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { MenuEntry } from '../menu/menu.js';

/** A host command appended to a plot's context menu. */
export interface LinkedChartAction {
  id: Key;
  label: string;
  isDisabled?: boolean | undefined;
  onAction: () => void;
}

/** Where a plot menu opened: an x coordinate in source units, and the channel of a stacked plot. */
export interface LinkedChartPlotTarget {
  x: number;
  channelId?: Key | undefined;
}

export type LinkedChartGetPlotActions = (
  target: LinkedChartPlotTarget,
) => readonly LinkedChartAction[];

export function toActionEntries(actions: readonly LinkedChartAction[]): MenuEntry[] {
  return actions.map((action) => ({
    id: 'action:' + toKeyIdentity(action.id),
    label: action.label,
    isDisabled: action.isDisabled,
    onAction: action.onAction,
  }));
}
