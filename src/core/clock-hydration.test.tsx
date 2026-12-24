import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { hydrateServerHtml } from '../../test/hydrate.js';
import { CalendarView } from '../components/calendar-view/calendar-view.js';
import { RelativeDateField } from '../components/relative-date-field/relative-date-field.js';
import { Timeline } from '../components/timeline/timeline.js';
import { UiProvider } from './provider.js';

// The server renders just before midnight, the client hydrates just after it: any read of the clock
// during either render would differ between them.
const serverTime = new Date('2026-10-31T23:58:00Z');
const clientTime = new Date('2026-11-01T00:03:00Z');

/** Server-renders the element at `serverTime`, then hydrates it at `clientTime`. */
async function hydrateAcrossMidnight(element: ReactElement) {
  vi.useFakeTimers({ now: serverTime, toFake: ['Date'] });
  const errors = vi.spyOn(console, 'error');
  const view = await hydrateServerHtml(<UiProvider locale="en-US">{element}</UiProvider>, {
    onServer: () => vi.setSystemTime(clientTime),
  });
  expect(view.onRecoverableError).not.toHaveBeenCalled();
  expect(errors).not.toHaveBeenCalled();
  return view;
}

describe('Hydration-stable clock', () => {
  it('UIC-PROVIDER-8.2 hydrates a relative date field, then reads it against the clock', async () => {
    const field = <RelativeDateField label="Due" defaultValue="2026-11-01" timeZone="UTC" />;
    const { serverHtml, host } = await hydrateAcrossMidnight(field);
    expect(serverHtml).toContain('Nov 1, 2026');
    expect(serverHtml).not.toContain('data-relation');
    expect(host.querySelector('.ui-relative-date-field')).toHaveAttribute(
      'data-relation',
      'present',
    );
    expect(host).toHaveTextContent('Today');
  });

  it('UIC-PROVIDER-8.2 draws a calendar without a date once hydrated, with today marked', async () => {
    const calendar = <CalendarView events={[]} aria-label="Plan" timeZone="UTC" />;
    const { serverHtml, host } = await hydrateAcrossMidnight(calendar);
    expect(serverHtml).toContain('aria-busy="true"');
    expect(serverHtml).not.toContain('role="grid"');
    const today = host.querySelector('[data-today="true"]');
    expect(today).toHaveAttribute('aria-current', 'date');
    expect(host.querySelector('.ui-calendar-view__title')).toHaveTextContent('November 2026');
  });

  it('UIC-PROVIDER-8.2 adds the timeline today marker once hydrated', async () => {
    const timeline = (
      <Timeline
        aria-label="Plan"
        rows={[{ id: 'beds', label: 'Beds' }]}
        items={[{ id: 'dig', rowId: 'beds', label: 'Dig', start: '2026-10-26', end: '2026-11-06' }]}
        scale="day"
      />
    );
    const { serverHtml, host } = await hydrateAcrossMidnight(timeline);
    expect(serverHtml).not.toContain('ui-timeline__today');
    expect(host.querySelector('.ui-timeline__today')).not.toBeNull();
  });
});
