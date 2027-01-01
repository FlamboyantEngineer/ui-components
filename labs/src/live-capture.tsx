// A live LinkedLineChart whose rows stream at their own rates, for the Chart lab.

import { useEffect, useState } from 'react';
import {
  appendLinkedSamples,
  type LinkedChartChannel,
  type LinkedChartSample,
  LinkedLineChart,
} from '../../src/components/chart/index.js';
import { Switch } from '../../src/components/switch/switch.js';

/** The simulated time one timer tick moves, in seconds. */
const tick = 0.05;
/** Each stream keeps its last 30 seconds. */
const kept = { keepSpan: 30 };
const statusNames = ['Idle', 'Busy', 'Error'] as const;

interface Streams {
  time: number;
  sensor: LinkedChartSample[];
  status: LinkedChartSample[];
  counter: LinkedChartSample[];
}

const start: Streams = { time: 0, sensor: [], status: [{ x: 0, y: 0 }], counter: [] };

/** A slow wave with some noise, read every tick. */
function readSensor(time: number) {
  return 2 + Math.sin(time * 0.9) + 0.4 * Math.sin(time * 5.3) + (Math.random() - 0.5) * 0.2;
}

/** The streams one tick later: the sensor every tick, the counter every half second, the status now and then. */
function advance(streams: Streams): Streams {
  const time = Number((streams.time + tick).toFixed(2));
  const step = Math.round(time / tick);
  const last = streams.status.at(-1)?.y ?? 0;
  const next = Math.random() < 0.6 ? (last + 1) % 2 : 2;
  return {
    time,
    sensor: appendLinkedSamples(streams.sensor, [{ x: time, y: readSensor(time) }], kept),
    counter:
      step % 10 === 0
        ? appendLinkedSamples(
            streams.counter,
            [{ x: time, y: null, value: (step / 10) % 256 }],
            kept,
          )
        : streams.counter,
    status:
      step % 24 === 0
        ? appendLinkedSamples(streams.status, [{ x: time, y: next }], kept)
        : streams.status,
  };
}

function useStreams(isRunning: boolean) {
  const [streams, setStreams] = useState(start);
  useEffect(() => {
    if (!isRunning) return undefined;
    const timer = setInterval(() => setStreams(advance), tick * 1000);
    return () => clearInterval(timer);
  }, [isRunning]);
  return streams;
}

/** The live capture: three rows streaming at their own rates, following the last 10 seconds. */
export function LiveCapture() {
  const [isRunning, setRunning] = useState(true);
  const streams = useStreams(isRunning);
  const channels: LinkedChartChannel[] = [
    { id: 'sensor', label: 'Sensor', unit: 'V', samples: streams.sensor },
    {
      id: 'status',
      label: 'Status',
      states: statusNames.map((label) => ({
        label,
        tone: label === 'Error' ? ('danger' as const) : undefined,
      })),
      stateStyle: 'segments',
      samples: streams.status,
    },
    { id: 'counter', label: 'Counter', bus: { bits: 8 }, states: [], samples: streams.counter },
  ];
  return (
    <div data-lab-case="live-capture">
      <div className="signal-options">
        <Switch isSelected={isRunning} onChange={setRunning}>
          Stream
        </Switch>
      </div>
      <LinkedLineChart
        label="Bench streams"
        channels={channels}
        layout="rows"
        rowHeight={40}
        liveSpan={10}
        allowsYZoom
        allowsYPan
        readings="hidden"
        formatX={(value) => `${value.toFixed(1)} s`}
        xLabel="Time"
      />
    </div>
  );
}
