'use client';

import { useRef, useState } from 'react';
import { useText } from '../../core/provider.js';
import { dashboardStrings } from '../../core/strings/index.js';
import { Dialog } from '../dialog/dialog.js';
import { NumberField } from '../number-field/number-field.js';
import { fillRange, findRangeProblem, getBoundFormat, readRange } from './axis-range.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import { channelTitle, type LinkedChartAxis } from './linked-model.js';
import type { LinkedChartYAxes } from './use-y-zoom.js';

/** An axis's name in the dialog: its channel's label and unit, or a shared axis's unit. */
function nameOf(axis: LinkedChartAxis): string {
  const [first] = axis.members;
  if (!first) return '';
  return axis.members.length > 1 ? (first.unit ?? first.label) : channelTitle(first);
}

function RangeDialog({ axis, yAxes }: { axis: LinkedChartAxis; yAxes: LinkedChartYAxes }) {
  const s = useText(dashboardStrings);
  // The range the axis showed when the dialog opened, and the bounds it filled in.
  const [shown] = useState(axis.y.domain);
  const [filled] = useState(() => fillRange(shown));
  const [boundFormat] = useState(() => getBoundFormat(shown));
  const [typed, setTyped] = useState<readonly [number | null, number | null]>(filled);
  // A field commits its draft on Control+Enter in the same key press that applies the range, so
  // Apply reads the bounds as the fields last committed them, not as this render saw them.
  const latest = useRef(typed);
  const type = (index: 0 | 1) => (value: number | null) => {
    const next: [number | null, number | null] = [...latest.current];
    next[index] = value;
    latest.current = next;
    setTyped(next);
  };
  const fields = useRef<HTMLDivElement>(null);
  const range = readRange(typed, filled, shown);
  const problem = findRangeProblem(range, axis.kind);
  const reasons = { missing: s.chartRangeMissing, order: s.chartRangeOrder, log: s.chartRangeLog };
  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) yAxes.closeRange();
      }}
      size="sm"
      submitOnEnter
      title={s.chartSetRangeTitle}
      description={s.chartSetRangeDescription(nameOf(axis))}
      // The minimum takes focus with its text selected, so typing replaces it.
      initialFocus={() => {
        const input = fields.current?.querySelector('input') ?? null;
        input?.select();
        return input;
      }}
      primaryAction={{
        label: s.chartApplyRange,
        isDisabled: problem !== undefined,
        onPress: (close) => {
          const applied = readRange(latest.current, filled, shown);
          if (!applied || findRangeProblem(applied, axis.kind)) return;
          yAxes.setRange(axis, applied);
          close();
        },
      }}
      error={problem ? reasons[problem] : undefined}
    >
      <div {...hooks.slot('range-fields')} ref={fields}>
        <NumberField
          label={s.chartMinimum}
          value={typed[0]}
          onChange={type(0)}
          formatOptions={boundFormat}
          tracksChanges={false}
        />
        <NumberField
          label={s.chartMaximum}
          value={typed[1]}
          onChange={type(1)}
          formatOptions={boundFormat}
          tracksChanges={false}
        />
      </div>
    </Dialog>
  );
}

/** The Set range dialog of the axis whose menu opened it, while that axis is drawn. */
export function AxisRangeDialog({
  axes,
  yAxes,
}: {
  axes: readonly LinkedChartAxis[];
  yAxes: LinkedChartYAxes;
}) {
  const axis = axes.find((candidate) => candidate.key === yAxes.rangeAxis);
  return axis && !axis.states ? <RangeDialog key={axis.key} axis={axis} yAxes={yAxes} /> : null;
}
