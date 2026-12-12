import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Checkbox } from '../../src/components/checkbox/checkbox.js';
import { ZoomControl } from '../../src/components/zoom-control/zoom-control.js';
import type { CanvasPoint, CanvasViewport } from '../../src/utils/canvas-viewport.js';
import { useCanvasViewport } from '../../src/utils/use-canvas-viewport.js';
import { LabOutput } from './lab-output.js';

const bounds = { x: 0, y: 0, width: 360, height: 160 };
const origin = { x: 40, y: 28, zoom: 100 };

function Drawing({ controlled }: { controlled: boolean }) {
  const [held, setHeld] = useState<CanvasViewport>(origin);
  const [middle, setMiddle] = useState(false);
  const [wheel, setWheel] = useState(true);
  const [filled, setFilled] = useState(false);
  const [point, setPoint] = useState<CanvasPoint | null>(null);
  const { viewport, viewportProps, size, fit, zoomTo, toContentPoint, setViewport, reveal } =
    useCanvasViewport({
      bounds,
      viewport: controlled ? held : undefined,
      defaultViewport: origin,
      onViewportChange: setHeld,
      panButton: middle ? 1 : 0,
      zoomsOnWheel: wheel,
    });
  const { x, y, zoom } = viewport;
  return (
    <>
      <Checkbox isSelected={middle} onChange={setMiddle}>
        Pan with middle button
      </Checkbox>
      <Checkbox isSelected={wheel} onChange={setWheel}>
        Wheel zoom
      </Checkbox>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <ZoomControl
          value={zoom}
          onChange={zoomTo}
          resetValue={100}
          formatOptions={{ maximumFractionDigits: 1 }}
        />
        <Button onPress={fit}>Fit drawing</Button>
        <Button onPress={() => setViewport(origin)}>Restore view</Button>
        <Button
          onPress={() => {
            zoomTo(200, { x: 0, y: 0 });
            reveal({ x: 260, y: 40, width: 80, height: 80 });
          }}
        >
          Zoom to circle
        </Button>
        <Button onPress={() => setFilled(!filled)}>Refresh drawing</Button>
      </div>
      <div
        {...viewportProps}
        aria-label="Drawing viewport"
        onPointerMoveCapture={(event) => setPoint(toContentPoint(event.clientX, event.clientY))}
        style={{
          height: 240,
          overflow: 'clip',
          ...viewportProps.style,
          border: '1px solid currentColor',
        }}
      >
        <svg
          width="100%"
          height="100%"
          role="img"
          aria-label={filled ? 'Two connected circles' : 'Two connected rings'}
        >
          <g
            transform={`translate(${x} ${y}) scale(${zoom / 100})`}
            stroke="currentColor"
            strokeWidth={2}
            fill={filled ? 'currentColor' : 'none'}
          >
            <rect {...bounds} fill="none" />
            <path d="M100 80 H260" />
            <circle cx={60} cy={80} r={40} />
            <circle cx={300} cy={80} r={40} />
          </g>
        </svg>
      </div>
      <LabOutput name="drawing-view">{[x, y, zoom].map(Math.round).join(', ')}</LabOutput>
      <p>
        Viewport {size?.width} × {size?.height}. Pointer in drawing units{' '}
        {point ? `${Math.round(point.x)}, ${Math.round(point.y)}` : '—'}
      </p>
    </>
  );
}

export function DrawingDemo() {
  const [controlled, setControlled] = useState(false);
  return (
    <div data-lab-demo="drawing">
      <Checkbox isSelected={controlled} onChange={setControlled}>
        Controlled drawing
      </Checkbox>
      <Drawing key={String(controlled)} controlled={controlled} />
    </div>
  );
}
