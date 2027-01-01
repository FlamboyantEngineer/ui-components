import { render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { StarGlyph } from '../../core/glyphs.js';
import { Legend as RootLegend } from '../../index.js';
import { Legend, type LegendItem } from './legend.js';

const items: LegendItem[] = [
  { id: 'a', label: 'Open', value: 12, color: '#336699' },
  { id: 'b', label: 'Closed', value: 'none yet', isValueMuted: true, mark: 'square' },
  { id: 'c', label: 'Route', mark: 'line', color: 'red' },
  { id: 'd', label: 'Starred', icon: StarGlyph },
  { id: 'e', label: 'Other', mark: 'none' },
];

describe('Legend', () => {
  it('UIC-LEGEND-1.1 is a named list of items with their marks, words and values', () => {
    const ref = createRef<HTMLUListElement>();
    const { container } = render(<Legend label="Layers" items={items} id="key" ref={ref} />);
    const list = screen.getByRole('list', { name: 'Layers' });
    expect(list).toBe(ref.current);
    expect(list).toHaveAttribute('id', 'key');
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Open12',
      'Closednone yet',
      'Route',
      'Starred',
      'Other',
    ]);
    const marks = container.querySelectorAll<HTMLElement>('.ui-legend__mark');
    expect([...marks].map((mark) => mark.getAttribute('data-mark'))).toEqual([
      'dot',
      'square',
      'line',
      'glyph',
      'none',
    ]);
    for (const mark of marks) expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(marks[0]?.style.getPropertyValue('--ui-legend-color')).toBe('#336699');
    expect(marks[1]?.style.getPropertyValue('--ui-legend-color')).toBe('');
    expect(marks[3]?.querySelector('svg')).toBeInTheDocument();
    const values = container.querySelectorAll('.ui-legend__value');
    expect(values).toHaveLength(2);
    expect(values[0]).not.toHaveAttribute('data-muted');
    expect(values[1]).toHaveAttribute('data-muted', 'true');
    expect(RootLegend).toBe(Legend);
    expectHooksMatchSpec(container, 'LEGEND');
  });

  it('UIC-LEGEND-1.2 publishes its layout and full width', () => {
    const { container, rerender } = render(<Legend label="Kinds" items={items} />);
    const list = screen.getByRole('list', { name: 'Kinds' });
    expect(list).toHaveAttribute('data-layout', 'rows');
    expect(list).not.toHaveAttribute('data-full-width');
    rerender(<Legend label="Kinds" items={items} layout="line" isFullWidth />);
    expect(list).toHaveAttribute('data-layout', 'line');
    expect(list).toHaveAttribute('data-full-width', 'true');
    expectHooksMatchSpec(container, 'LEGEND');
  });
});
