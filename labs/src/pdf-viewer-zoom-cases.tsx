// A PDF viewer lab case in which the caller holds the zoom: its own buttons set a percentage or a
// fit mode, and the viewer's controls report back through the same state. Lab-only presentation is
// inline.

import { useState } from 'react';

import { Button } from '../../src/components/button/button.js';
import { PdfViewer, type PdfZoom } from '../../src/components/pdf-viewer/index.js';
import { LabReadout } from './lab-output.js';
import { loadEngine, sampleUrl, workerSrc } from './pdf-viewer-cases.js';

const presets: readonly { label: string; zoom: PdfZoom }[] = [
  { label: '50%', zoom: 50 },
  { label: 'Fit width', zoom: 'page-width' },
  { label: 'Fit page', zoom: 'page-fit' },
];

/** The caller's zoom buttons and the viewer's own controls drive one zoom. */
export function CallerZoom() {
  const [zoom, setZoom] = useState<PdfZoom>('page-fit');
  const [percent, setPercent] = useState<number | null>(null);
  return (
    <div data-lab-case="caller-zoom">
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        {presets.map((preset) => (
          <Button key={preset.label} size="sm" onPress={() => setZoom(preset.zoom)}>
            {preset.label}
          </Button>
        ))}
      </div>
      <div style={{ height: 420, maxWidth: 800 }}>
        <PdfViewer
          aria-label="Caller zoom report"
          source={sampleUrl}
          loadEngine={loadEngine}
          workerSrc={workerSrc}
          zoom={zoom}
          onZoomChange={(next, applied) => {
            setZoom(next);
            setPercent(applied);
          }}
        />
      </div>
      <LabReadout name="caller-zoom" label="Zoom" value={String(zoom)} />
      <LabReadout
        name="caller-percent"
        label="Applied"
        value={percent === null ? '—' : Math.round(percent)}
      />
    </div>
  );
}
