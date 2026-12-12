import { useMemo, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  getYAxisKey,
  type LinkedChartAction,
  type LinkedChartChannel,
  type LinkedChartCursor,
  type LinkedChartLayout,
  type LinkedChartMark,
  type LinkedChartPlotTarget,
  LinkedLineChart,
} from '../../src/components/chart/index.js';
import { ContextMenuTrigger } from '../../src/components/context-menu/context-menu.js';
import { Menu } from '../../src/components/menu/menu.js';
import { Switch } from '../../src/components/switch/switch.js';
import { SuccessGlyph, XCircleGlyph } from '../../src/core/glyphs.js';
import type { Key } from '../../src/core/props.js';
import type { ScaleInterval } from '../../src/utils/linear-scale.js';
import {
  initialCursors,
  microseconds,
  overlayChannels,
  type OverlayRow,
  overlayRows,
  overlayXUnits,
  type Reading,
} from './chart-overlay-data.js';

function Verdict({ verdict }: { verdict: 'pass' | 'fail' | undefined }) {
  if (!verdict) return null;
  const Glyph = verdict === 'pass' ? SuccessGlyph : XCircleGlyph;
  return (
    <span className="verdict" data-verdict={verdict} role="img" aria-label={verdict}>
      <Glyph aria-hidden="true" />
    </span>
  );
}

/** The `@` sits in a fixed middle track, so it stays put as the readings change width. */
function ReadingCell({ reading }: { reading: Reading | undefined }) {
  if (!reading) return null;
  if (reading.at === undefined) return reading.value;
  return (
    <span className="paired">
      <span>{reading.value}</span>
      <span aria-hidden="true">@</span>
      <span>{reading.at}</span>
    </span>
  );
}

/** What the host builds from the chart's props: its own rows, order, spans and actions. */
function ReadingsTable({
  rows,
  channels,
  selected,
  onSelect,
  onLog,
}: {
  rows: readonly OverlayRow[];
  channels: readonly { id: Key; label: string; unit?: string | undefined }[];
  selected: string | undefined;
  onSelect: (id: string) => void;
  onLog: (row: OverlayRow) => void;
}) {
  const [target, setTarget] = useState<OverlayRow>();
  return (
    <ContextMenuTrigger aria-label="Reading actions">
      <div
        className="readings"
        onContextMenu={(event) => {
          const { target } = event;
          const id = target instanceof Element ? target.closest('tr')?.dataset.row : undefined;
          setTarget(rows.find((row) => row.id === id));
        }}
      >
        <table>
          <caption>
            Readings (app table) · Peak, Half amplitude and Peak power times count from Start
          </caption>
          <thead>
            <tr>
              <th scope="col">Measurement</th>
              {channels.map((c, series) => (
                <th key={String(c.id)} scope="col" data-series={series}>
                  {c.label} ({c.unit})
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} data-row={row.id} aria-current={row.id === selected || undefined}>
                <th scope="row">
                  <button type="button" onClick={() => onSelect(row.id)}>
                    {row.label}
                  </button>
                  {row.limits ? <small>{row.limits}</small> : null}
                </th>
                {row.merged ? (
                  <td colSpan={channels.length}>
                    <ReadingCell reading={row.merged} />
                    <Verdict verdict={row.verdicts?.get('all')} />
                  </td>
                ) : (
                  channels.map((c) => (
                    <td key={String(c.id)}>
                      <ReadingCell reading={row.byChannel?.get(c.id)} />
                      <Verdict verdict={row.verdicts?.get(c.id)} />
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Menu
        items={[
          {
            id: 'log',
            label: 'Log this reading',
            isDisabled: !target,
            onAction: () => {
              if (target) onLog(target);
            },
          },
        ]}
      />
    </ContextMenuTrigger>
  );
}

const overlayStyles = `
.overlay-capture { display: grid; gap: 12px; min-width: 0; }
.overlay-capture .overlay-options { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; }
.overlay-capture .overlay-options output { color: var(--ref-muted); font-size: var(--ref-font-size-sm); }
.overlay-capture .readings { overflow-x: auto; font-variant-numeric: tabular-nums; }
.overlay-capture table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.overlay-capture caption { text-align: start; font-weight: var(--ref-font-weight-strong); padding-block-end: 6px; }
.overlay-capture :is(th, td) { padding: 4px 8px; border-block-end: 1px solid var(--ref-border); text-align: start; }
.overlay-capture thead th { color: var(--ref-muted); font-weight: var(--ref-font-weight-strong); }
.overlay-capture thead th:first-child { width: 34%; }
.overlay-capture thead th[data-series='0'] { box-shadow: inset 0 -3px 0 var(--ref-category-0); }
.overlay-capture thead th[data-series='1'] { box-shadow: inset 0 -3px 0 var(--ref-category-1); }
.overlay-capture thead th[data-series='2'] { box-shadow: inset 0 -3px 0 var(--ref-category-2); }
.overlay-capture tbody th { display: flex; gap: 8px; align-items: baseline; }
.overlay-capture tbody th button { all: unset; cursor: pointer; font-weight: var(--ref-font-weight-strong); }
.overlay-capture tbody th button:focus-visible { outline: var(--ref-focus-ring); }
.overlay-capture tbody th small { margin-inline-start: auto; color: var(--ref-muted); font-weight: normal; }
.overlay-capture tr[aria-current] > * { background: var(--ref-selected); }
.overlay-capture td { white-space: nowrap; }
.overlay-capture .paired { display: inline-grid; grid-template-columns: 1fr auto 1fr; gap: 6px; width: calc(100% - 24px); }
.overlay-capture .paired > :first-child { text-align: end; }
.overlay-capture .paired > :nth-child(2) { color: var(--ref-muted); }
.overlay-capture .verdict { display: inline-flex; inline-size: 16px; vertical-align: middle; margin-inline-start: 6px; }
.overlay-capture .verdict svg { inline-size: 16px; block-size: 16px; }
.overlay-capture .verdict[data-verdict='pass'] { color: var(--ref-success, green); }
.overlay-capture .verdict[data-verdict='fail'] { color: var(--ref-danger, crimson); }
`;

const markRow = (mark: LinkedChartMark) =>
  mark.type === 'cursor' ? 'cursor:' + String(mark.id) : undefined;

function describeRanges(
  ranges: ReadonlyMap<string, ScaleInterval>,
  channels: readonly LinkedChartChannel[],
  layout: LinkedChartLayout,
) {
  const names = new Map(
    channels.map((channel) => [
      getYAxisKey(channel, layout),
      layout === 'overlay' ? (channel.yAxis ?? channel.id) : channel.id,
    ]),
  );
  const zoomed = [...ranges].map(
    ([axis, [low, high]]) => `${String(names.get(axis))} ${low.toFixed(2)} to ${high.toFixed(2)}`,
  );
  return zoomed.length ? 'Y ranges: ' + zoomed.join(', ') : 'Y axes at full range';
}

export function ChartOverlayCases() {
  const [cursors, setCursors] = useState<readonly LinkedChartCursor[]>(initialCursors);
  const [isOverlay, setOverlay] = useState(true);
  const [withProbe, setProbe] = useState(false);
  const [allowsYZoom, setAllowsYZoom] = useState(true);
  const [allowsYPan, setAllowsYPan] = useState(true);
  const [yRanges, setYRanges] = useState<ReadonlyMap<string, ScaleInterval>>(new Map());
  const [selected, setSelected] = useState<string>();
  const [entry, setEntry] = useState('No reading logged');
  const start = cursors.find((c) => c.id === 'start')?.value ?? 0;
  const layout = isOverlay ? 'overlay' : 'stacked';
  const channels = useMemo(() => overlayChannels(start, withProbe), [start, withProbe]);
  const rows = useMemo(() => overlayRows(channels, cursors), [channels, cursors]);
  const getPlotActions = (target: LinkedChartPlotTarget): readonly LinkedChartAction[] => [
    {
      id: 'start-here',
      label: 'Move Start here',
      onAction: () =>
        setCursors(cursors.map((c) => (c.id === 'start' ? { ...c, value: target.x } : c))),
    },
  ];
  return (
    <div className="overlay-capture">
      <style>{overlayStyles}</style>
      <div className="overlay-options">
        <Switch
          isSelected={isOverlay}
          onChange={(next) => {
            setOverlay(next);
            setYRanges(new Map());
          }}
        >
          Overlay channels
        </Switch>
        <Switch
          isSelected={withProbe}
          onChange={(next) => {
            setProbe(next);
            if (!isOverlay) setYRanges(new Map());
          }}
        >
          Second voltage probe (shares the V axis)
        </Switch>
        <Switch isSelected={allowsYZoom} onChange={setAllowsYZoom}>
          Ctrl+wheel over a Y axis zooms it
        </Switch>
        <Switch isSelected={allowsYPan} onChange={setAllowsYPan}>
          Ctrl+drag on a Y axis moves it
        </Switch>
        <output>
          Start at {microseconds(start)} · {entry}
        </output>
        <output>{describeRanges(yRanges, channels, layout)}</output>
        <Button size="sm" isDisabled={!yRanges.size} onPress={() => setYRanges(new Map())}>
          Reset Y axes
        </Button>
      </div>
      <LinkedLineChart
        label="Pulse capture"
        layout={layout}
        readings="hidden"
        xLabel="Time (µs)"
        formatX={microseconds}
        xUnits={overlayXUnits}
        channels={channels}
        cursors={cursors}
        onCursorsChange={setCursors}
        highlights={rows.find((row) => row.id === selected)?.highlights}
        onMarkSelect={(mark) => setSelected(markRow(mark))}
        getPlotActions={getPlotActions}
        allowsYZoom={allowsYZoom}
        allowsYPan={allowsYPan}
        yRanges={yRanges}
        onYRangesChange={setYRanges}
      />
      <ReadingsTable
        rows={rows}
        channels={channels}
        selected={selected}
        onSelect={setSelected}
        onLog={(row) => setEntry('Logged ' + row.label)}
      />
    </div>
  );
}
