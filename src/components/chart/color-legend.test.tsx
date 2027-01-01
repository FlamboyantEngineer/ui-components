import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { ColorLegend, orderColorLegendEntries, toColorLegendRamp } from './color-legend.js';

const warm = [
  { position: 0, color: 'rgb(0, 0, 255)' },
  { position: 0.5, color: 'rgb(0, 128, 0)' },
  { position: 1, color: 'rgb(255, 0, 0)' },
];

const description = (element: HTMLElement) => {
  const id = element.getAttribute('aria-describedby') ?? '';
  return document.getElementById(id)?.textContent;
};

describe('ColorLegend', () => {
  it('UIC-CHART-17.1 UIC-CHART-17.2 draws a named ramp with ticks, lines and swatches', () => {
    render(
      <ColorLegend
        label="Room"
        unit="°C"
        stops={warm}
        ticks={[
          { position: 1, label: '35' },
          { position: 0, label: '15' },
          { position: 0.5, label: '25' },
          { position: 0.75, label: ' ' },
        ]}
        lines={[0.25, 2]}
        swatches={[
          { label: 'Below 15', color: 'rgb(0, 0, 128)' },
          { label: 'Missing', pattern: <svg aria-hidden="true" /> },
        ]}
      />,
    );
    const legend = screen.getByRole('img', { name: 'Room [°C]' });
    expect(legend).toHaveClass('ui-color-legend');
    expect(legend).toHaveAttribute('data-orientation', 'vertical');
    expect(legend).not.toHaveAttribute('tabindex');
    expect(description(legend)).toBe('15, 25, 35, Below 15, Missing');
    const ramp = legend.querySelector<HTMLElement>('.ui-color-legend__ramp');
    expect(ramp?.style.getPropertyValue('--ui-color-legend-ramp')).toBe(
      'linear-gradient(to top, rgb(0, 0, 255) 0%, rgb(0, 128, 0) 50%, rgb(255, 0, 0) 100%)',
    );
    const ticks = [...legend.querySelectorAll<HTMLElement>('.ui-color-legend__tick')];
    expect(ticks.map((tick) => tick.textContent)).toEqual(['15', '25', '35']);
    expect(ticks.map((tick) => tick.style.getPropertyValue('--ui-color-legend-position'))).toEqual([
      '0%',
      '50%',
      '100%',
    ]);
    expect(legend.querySelectorAll('.ui-color-legend__line')).toHaveLength(1);
    const swatches = [...legend.querySelectorAll<HTMLElement>('.ui-color-legend__swatch')];
    expect(swatches[0]?.style.getPropertyValue('--ui-color-legend-swatch-color')).toBe(
      'rgb(0, 0, 128)',
    );
    expect(swatches[1]).toHaveAttribute('data-pattern', 'true');
    expectHooksMatchSpec(document.body, 'CHART', {
      slots: [
        'ui-color-legend__title',
        'ui-color-legend__ramp',
        'ui-color-legend__line',
        'ui-color-legend__tick',
        'ui-color-legend__tick-label',
        'ui-color-legend__swatches',
        'ui-color-legend__swatch-item',
        'ui-color-legend__swatch',
        'ui-color-legend__swatch-label',
      ],
    });
  });

  it('UIC-CHART-17.1 orders, clamps and dedupes stops, and runs a horizontal ramp to the right', () => {
    expect(
      orderColorLegendEntries([
        { position: 2, color: 'c' },
        { position: Number.NaN, color: 'x' },
        { position: -1, color: 'a' },
        { position: 0, color: 'b' },
        { position: 0.5, color: 'm' },
      ]),
    ).toEqual([
      { position: 0, color: 'a' },
      { position: 0.5, color: 'm' },
      { position: 1, color: 'c' },
    ]);
    expect(toColorLegendRamp(warm.slice(0, 2), 'horizontal')).toBe(
      'linear-gradient(to right, rgb(0, 0, 255) 0%, rgb(0, 128, 0) 50%)',
    );
    render(
      <ColorLegend
        label="Offset"
        orientation="horizontal"
        stops={warm}
        ticks={[{ position: 0, label: '-6' }]}
      />,
    );
    expect(screen.getByRole('img', { name: 'Offset' })).toHaveAttribute(
      'data-orientation',
      'horizontal',
    );
  });

  it('UIC-CHART-17.3 shows no data without two stops or a tick', () => {
    const { rerender } = render(
      <ColorLegend
        label="Empty"
        stops={warm.slice(0, 1)}
        ticks={[{ position: 0, label: '0' }]}
        swatches={[{ label: 'Missing', color: 'gray' }]}
      />,
    );
    const legend = screen.getByRole('img', { name: 'Empty' });
    expect(legend).toHaveAttribute('data-empty', 'true');
    expect(legend.querySelector('.ui-color-legend__ramp')).toBeNull();
    expect(legend.querySelector('.ui-color-legend__empty')).toHaveTextContent('No data');
    expect(description(legend)).toBe('No data, Missing');
    rerender(<ColorLegend label="Empty" stops={warm} ticks={[{ position: 0.5, label: '' }]} />);
    expect(screen.getByRole('img', { name: 'Empty' })).toHaveAttribute('data-empty', 'true');
    expectHooksMatchSpec(document.body, 'CHART', { slots: ['ui-color-legend__empty'] });
  });
});
