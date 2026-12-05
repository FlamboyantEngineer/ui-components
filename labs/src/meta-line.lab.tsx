import { useState } from 'react';
import {
  formatMetaLine,
  MetaLine,
  type MetaLineItem,
} from '../../src/components/meta-line/index.js';
import { CalendarGlyph, ClockGlyph, UsersGlyph } from '../../src/core/glyphs.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';

const entrySets = new Map<string, readonly MetaLineItem[]>([
  ['one', ['Lisbon']],
  ['several', ['Lisbon', 'Portugal', '545,000 people']],
  ['empty entries', [null, 'Lisbon', '', false, 'Portugal', undefined, '  ']],
  ['zero', ['Orchard', 0, 'crates left']],
  [
    'nodes',
    [
      <a key="link" href="#lisbon">
        Lisbon
      </a>,
      <time key="time" dateTime="2026-10-08">
        October 8
      </time>,
      <strong key="count">12 visits</strong>,
    ],
  ],
  [
    'labels',
    [
      { icon: CalendarGlyph, label: 'October 8', size: 'sm' },
      { icon: UsersGlyph, label: '3 people', size: 'sm' },
      { icon: ClockGlyph, size: 'sm' },
      { label: 'Draft' },
    ],
  ],
  ['none', [null, '', false]],
]);
const sets = [...entrySets.keys()];

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount((value) => value + 1)}>
      Clicked {count}
    </button>
  );
}

function ToggleDemo() {
  const [leading, setLeading] = useState(true);
  return (
    <div data-lab-toggle>
      <p>
        <label>
          <input
            type="checkbox"
            checked={leading}
            onChange={(event) => setLeading(event.target.checked)}
          />{' '}
          Show the leading entry
        </label>
      </p>
      <p>
        <MetaLine
          items={[leading ? 'Updated today' : null, <Counter key="counter" />, '3 notes']}
        />
      </p>
      <p>
        Text form: <code>{formatMetaLine([leading ? 'Updated today' : null, '3 notes'])}</code>
      </p>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Entries"
      description="Empty entries leave no separator, zero stays, and a line with nothing left renders nothing. Label entries draw a Label: an icon before text, an icon alone or text alone. The narrow column is 160px."
    >
      <StateMatrix
        axes={{ entries: sets, container: ['wide', 'narrow'] }}
        render={({ entries, container }) => {
          const line = <MetaLine items={entrySets.get(entries) ?? []} />;
          return container === 'narrow' ? <div style={{ width: 160 }}>{line}</div> : line;
        }}
      />
    </LabSection>
    <LabSection
      title="Changing entries"
      description="The button keeps its count while the entry before it comes and goes."
    >
      <ToggleDemo />
    </LabSection>
  </>,
);
