// What a linked chart draws and measures of a state channel in one view (specs/CHART.md,
// UIC-CHART-18).

import type { LinearScale } from '../../utils/linear-scale.js';
import { sliceSamples } from './linked-channel.js';
import type { PreparedChannel } from './linked-model.js';
import type { StateModel } from './linked-states.js';
import { drawSegments, drawSteps, findStateRuns } from './state-runs.js';

/** A state channel's runs in view and the paths that draw them. */
function drawStates(
  prepared: PreparedChannel & { states: StateModel },
  x: LinearScale,
  hold?: number,
) {
  const { states, y } = prepared;
  const runs = findStateRuns(sliceSamples(prepared.samples, x.domain), x, hold);
  return {
    runs,
    steps: states.style === 'steps' ? drawSteps(runs, states, y) : undefined,
    segments: states.style === 'segments' ? drawSegments(runs, states, y) : undefined,
  };
}

/**
 * A state lane: its runs instead of a trace, and no amplitude measurements, so placements at a
 * minimum, a maximum or a crossing are unavailable. Cursors snap to its changes in view.
 */
export function drawStateLane(
  prepared: PreparedChannel & { states: StateModel },
  x: LinearScale,
  hold: number | undefined,
) {
  const [low, high] = x.domain;
  const visible = prepared.measured.filter((p) => p.x >= low && p.x <= high);
  return {
    states: drawStates(prepared, x, hold),
    line: { path: '', displayed: visible },
    reference: '',
    band: '',
    measurements: {
      min: undefined,
      max: undefined,
      minSample: undefined,
      maxSample: undefined,
      peakToPeak: null,
      rising: undefined,
      falling: undefined,
      outside: undefined,
      samples: visible,
    },
  };
}
