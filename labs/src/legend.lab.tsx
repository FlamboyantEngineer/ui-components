import { useState } from 'react';
import { Stack } from '../../src/components/layout/layout.js';
import { Legend, type LegendItem } from '../../src/components/legend/index.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import { MapPinGlyph, StarGlyph } from '../../src/core/glyphs.js';
import { LabSection, mountLab, readChoice } from './chrome/index.js';

const layers: LegendItem[] = [
  { id: 'roads', label: 'Roads', mark: 'line', color: 'var(--ref-category-0)', value: 128 },
  {
    id: 'rivers',
    label: 'Rivers and lakes',
    mark: 'line',
    color: 'var(--ref-category-5)',
    value: 34,
  },
  { id: 'parks', label: 'Parks', mark: 'square', color: 'var(--ref-category-1)', value: 12 },
  { id: 'stops', label: 'Stops', icon: MapPinGlyph, value: 57 },
  {
    id: 'planned',
    label: 'Planned routes, drawn only once they are approved by the board',
    mark: 'dot',
    color: 'var(--ref-category-2)',
    value: 'none yet',
    isValueMuted: true,
  },
];

const kinds: LegendItem[] = [
  { id: 'a', label: 'Sensor', color: 'var(--ref-category-0)' },
  { id: 'b', label: 'Valve', color: 'var(--ref-category-1)', mark: 'square' },
  { id: 'c', label: 'Pipe', color: 'var(--ref-category-5)', mark: 'line' },
  { id: 'd', label: 'Favorite', icon: StarGlyph },
  { id: 'e', label: 'Unmarked', mark: 'none' },
];

const layouts = ['rows', 'line'] as const;

function LayoutsDemo() {
  const [layout, setLayout] = useState<(typeof layouts)[number]>('rows');
  return (
    <Stack space="md" data-lab-demo="layouts">
      <SegmentedChoice
        aria-label="Layout"
        sizing="content"
        options={layouts.map((id) => ({ id, label: id }))}
        value={layout}
        onChange={(value) => setLayout(readChoice(layouts, value, 'rows'))}
      />
      <Legend label="Map layers" items={layers} layout={layout} />
    </Stack>
  );
}

function LegendLab() {
  return (
    <>
      <LabSection
        title="Rows and a line"
        description="In rows the marks stand in one column, the labels start on one line and the values end on one; a long label wraps. A line sets the items side by side and wraps where the room ends."
      >
        <LayoutsDemo />
      </LabSection>
      <LabSection
        title="Marks"
        description="A dot, a square, a line, a glyph, or no mark, each in its color or the text color."
      >
        <div data-lab-demo="marks">
          <Legend label="Kinds of points" items={kinds} layout="line" />
        </div>
      </LabSection>
      <LabSection title="Full width" description="Rows as wide as the room, values at its end.">
        <div data-lab-demo="full-width">
          <Legend label="Layers, full width" items={layers.slice(0, 3)} isFullWidth />
        </div>
      </LabSection>
    </>
  );
}

mountLab(<LegendLab />);
