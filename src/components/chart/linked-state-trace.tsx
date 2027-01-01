'use client';

// A state channel's drawing: its steps or segments, the names in its runs and the points where it
// is sampled (specs/CHART.md, UIC-CHART-18).

import { useMemo, useRef } from 'react';
import { useTextWidths } from '../../utils/use-widest-text-width.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import type { DrawnChannel } from './linked-model.js';
import type { StateModel } from './linked-states.js';
import {
  type MeasureText,
  placeSamplePoints,
  placeStateNames,
  samplePointPath,
} from './state-marks.js';

/** The width of a character where no canvas can measure text, in pixels. */
const fallbackWidth = 7;

/** Every character a lane's names and values may take: its states' and a bus's digits. */
const digits = '0123456789ABCDEFxb_';

function useMeasure(model: StateModel) {
  const ref = useRef<SVGGElement>(null);
  const glyphs = useMemo(() => {
    const set = new Set(digits);
    for (const state of model.states) for (const glyph of state.label) set.add(glyph);
    return [...set];
  }, [model]);
  const widths = useTextWidths(ref, glyphs);
  const measure: MeasureText = (text) => {
    let width = 0;
    for (const glyph of text) width += widths?.get(glyph) ?? fallbackWidth;
    return width;
  };
  return { ref, measure };
}

/** What a state or segment path publishes: its state, tone and whether it floats. */
function stateData(model: StateModel, key: string) {
  const state = key === 'value' ? undefined : model.states[Number(key)];
  return { state: key, tone: state?.tone, floating: state?.isFloating };
}

function StatePaths({ lane, model }: { lane: DrawnChannel; model: StateModel }) {
  const { steps, segments } = lane.states ?? {};
  if (steps)
    return (
      <>
        <path {...hooks.slot('state-edge')} d={steps.edges} fill="none" />
        {steps.levels.map(({ key, d }) => (
          <path key={key} {...hooks.slot('state', stateData(model, key))} d={d} fill="none" />
        ))}
      </>
    );
  if (!segments) return null;
  return (
    <>
      {segments.shapes.map(({ key, d }) => (
        <path key={'s' + key} {...hooks.slot('segment', stateData(model, key))} d={d} />
      ))}
      {segments.floating.map(({ key, d }) => (
        <path key={'f' + key} {...hooks.slot('segment', stateData(model, key))} d={d} fill="none" />
      ))}
      {segments.lines.map(({ key, d }) => (
        <path key={'l' + key} {...hooks.slot('segment-edge', stateData(model, key))} d={d} />
      ))}
    </>
  );
}

const baselines = { above: 'auto', below: 'hanging', middle: 'central' } as const;

/** The lane's steps or segments, with the names that fit their runs. */
export function StateTrace({ lane, emphasized }: { lane: DrawnChannel; emphasized: boolean }) {
  const model = lane.model;
  if (!model) return null;
  return <StateDrawing lane={lane} model={model} emphasized={emphasized} />;
}

function StateDrawing({
  lane,
  model,
  emphasized,
}: {
  lane: DrawnChannel;
  model: StateModel;
  emphasized: boolean;
}) {
  const { ref, measure } = useMeasure(model);
  const names = placeStateNames(lane, measure);
  return (
    <g ref={ref} {...hooks.slot('states', { style: model.style, highlighted: emphasized })}>
      <StatePaths lane={lane} model={model} />
      {names.map((name) => (
        <text
          key={name.key}
          {...hooks.slot('state-name', stateData(model, String(name.state ?? 'value')))}
          direction="ltr"
          x={name.x}
          y={name.y}
          textAnchor={name.place === 'middle' ? 'middle' : 'start'}
          dominantBaseline={baselines[name.place]}
        >
          {name.text}
        </text>
      ))}
    </g>
  );
}

/** Points where the lane is read, at its clock's edges. */
export function SamplePoints({
  lane,
  lanes,
}: {
  lane: DrawnChannel;
  lanes: readonly DrawnChannel[];
}) {
  const sampling = lane.channel.sampling;
  if (!sampling) return null;
  const shape = sampling.shape ?? 'circle';
  const points = placeSamplePoints(lane, lanes);
  return (
    <g aria-hidden="true" pointerEvents="none">
      {points.map((point, index) => {
        const state = point.state === undefined ? undefined : lane.model?.states[point.state];
        return (
          <path
            key={index}
            {...hooks.slot('sample-point', {
              shape,
              state: point.state,
              tone: sampling.tone ?? state?.tone,
            })}
            d={samplePointPath(shape, point.x, point.y)}
          />
        );
      })}
    </g>
  );
}
