import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, StrictMode, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { countCommits } from '../../../test/render-counts.js';
import { Button } from '../button/button.js';
import { type AnnounceOptions, Announcer, useAnnounce } from './announcer.js';

function Saver({ text, options }: { text: string; options?: AnnounceOptions }) {
  const announce = useAnnounce();
  return <Button onPress={() => announce(text, options)}>Announce {text}</Button>;
}

/** Announces "Ready" once it is mounted. */
function Ready() {
  const announce = useAnnounce();
  useEffect(() => announce('Ready'), [announce]);
  return null;
}

/** Announces three things in one press, two of them politely. */
function Remover() {
  const announce = useAnnounce();
  return (
    <Button
      onPress={() => {
        announce('Row removed');
        announce('3 results');
        announce('Connection lost', { politeness: 'assertive' });
      }}
    >
      Remove
    </Button>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

const page = (text: string) => (
  <Announcer data-scope="page">
    <p>{text}</p>
  </Announcer>
);

/** A saver in an announcer under an `Activity` in `mode`. */
const shownSaver = (mode: 'visible' | 'hidden') => (
  <Activity mode={mode}>
    <Announcer>
      <Saver text="Saved" />
    </Announcer>
  </Activity>
);

describe('Announcer', () => {
  it('UIC-ANNOUNCER-1.1 renders a polite and an assertive live region, hidden from view', () => {
    const { container } = render(
      <Announcer className="page-announcer" data-area="editor" id="announcer">
        <p>Body</p>
      </Announcer>,
    );
    const root = container.querySelector('.ui-announcer');
    expect(root).toHaveClass('ui-visually-hidden', 'page-announcer');
    expect(root).toHaveAttribute('data-area', 'editor');
    expect(root).toHaveAttribute('id', 'announcer');
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
    expect(screen.getByText('Body')).toBeVisible();
    expectHooksMatchSpec(container, 'ANNOUNCER', {
      slots: ['polite', 'assertive'],
      callerAttributes: ['data-area'],
    });
  });

  it('UIC-ANNOUNCER-1.2 reads text through the region its politeness names', async () => {
    const user = userEvent.setup();
    render(
      <Announcer>
        <Saver text="Saved" />
        <Saver text="Connection lost" options={{ politeness: 'assertive' }} />
      </Announcer>,
    );
    await user.click(screen.getByRole('button', { name: 'Announce Saved' }));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
    await user.click(screen.getByRole('button', { name: 'Announce Connection lost' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Connection lost');
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  it('UIC-ANNOUNCER-1.2 empties a region seven seconds after its last announcement', async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <Announcer>
        <Saver text="Saved" />
        <Saver text="Connection lost" options={{ politeness: 'assertive' }} />
      </Announcer>,
    );
    await user.click(screen.getByRole('button', { name: 'Announce Saved' }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    await user.click(screen.getByRole('button', { name: 'Announce Connection lost' }));
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('alert')).toHaveTextContent('Connection lost');
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });

  it('UIC-ANNOUNCER-1.2 keeps no message past its delay when its effects run again', async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { rerender } = render(
      <StrictMode>
        <Announcer>
          <Ready />
        </Announcer>
      </StrictMode>,
    );
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    rerender(shownSaver('visible'));
    await user.click(screen.getByRole('button', { name: 'Announce Saved' }));
    rerender(shownSaver('hidden'));
    rerender(shownSaver('visible'));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('UIC-ANNOUNCER-1.3 adds repeated text again, as its own message', async () => {
    const user = userEvent.setup();
    render(
      <Announcer>
        <Saver text="Saved" />
      </Announcer>,
    );
    const button = screen.getByRole('button', { name: 'Announce Saved' });
    await user.click(button);
    await user.click(button);
    const messages = within(screen.getByRole('status')).getAllByText('Saved');
    expect(messages).toHaveLength(2);
    expect(messages[1]).toHaveAttribute('aria-atomic', 'true');
  });

  it('UIC-ANNOUNCER-1.2 reads every announcement made in one tick', async () => {
    const user = userEvent.setup();
    render(
      <Announcer>
        <Remover />
      </Announcer>,
    );
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const status = screen.getByRole('status');
    expect([...status.children].map((node) => node.textContent)).toEqual([
      'Row removed',
      '3 results',
    ]);
    expect(screen.getByRole('alert')).toHaveTextContent('Connection lost');
    expectHooksMatchSpec(document.body, 'ANNOUNCER', { slots: ['polite', 'assertive', 'message'] });
  });

  it('UIC-ANNOUNCER-1.4 serves the nearest announcer and does nothing outside one', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <>
        <Saver text="Nowhere" />
        <Announcer data-scope="outer">
          <Saver text="Outer" />
          <Announcer data-scope="inner">
            <Saver text="Inner" />
          </Announcer>
        </Announcer>
      </>,
    );
    const region = (scope: string) =>
      container.querySelector(`[data-scope="${scope}"] .ui-announcer__polite`);
    await user.click(screen.getByRole('button', { name: 'Announce Inner' }));
    expect(region('inner')).toHaveTextContent('Inner');
    expect(region('outer')).toBeEmptyDOMElement();
    await user.click(screen.getByRole('button', { name: 'Announce Outer' }));
    expect(region('outer')).toHaveTextContent('Outer');
    expect(region('inner')).toHaveTextContent('Inner');
    await user.click(screen.getByRole('button', { name: 'Announce Nowhere' }));
    for (const live of container.querySelectorAll('.ui-announcer__polite')) {
      expect(live).not.toHaveTextContent('Nowhere');
    }
  });

  it('UIC-ANNOUNCER-1.5 draws only itself when drawn again with only new children', async () => {
    const { rerender } = render(page('Some text'));
    const counts = await countCommits(() => {
      rerender(page('Some text'));
    });
    expect(counts.drawn).toMatchObject({ Announcer: 1 });
    expect(counts.drawn.AnnouncerRegions).toBeUndefined();
    expect(counts.drawn.VisuallyHidden).toBeUndefined();
  });
});
