import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactNode, useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { requireDefined } from '../../utils/require-defined.js';
import {
  ScrollOverview,
  type ScrollOverviewProps,
  type ScrollOverviewSource,
} from './scroll-overview.js';

interface OverviewOptions extends Omit<ScrollOverviewProps, 'scrollRef'> {
  /** One layer of markers, shorthand for `overviewLayers` in these tests. */
  markers?: readonly ScrollOverviewSource[];
  children?: ReactNode;
}

/** A scroll container 100 pixels tall over 1000 pixels of content, with the overview after it. */
function Scroller({ children, markers, ...overview }: OverviewOptions) {
  const scrollRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <div
        ref={(element) => {
          scrollRef.current = element;
          if (!element) return;
          Object.defineProperty(element, 'clientHeight', { value: 100, configurable: true });
          Object.defineProperty(element, 'scrollHeight', { value: 1000, configurable: true });
        }}
      >
        {children}
      </div>
      <ScrollOverview
        scrollRef={scrollRef}
        {...(markers ? { overviewLayers: [{ name: 'markers', markers }] } : {})}
        {...overview}
      />
    </>
  );
}

function strip(container: HTMLElement) {
  return requireDefined(container.querySelector<HTMLElement>('.ui-scroll-overview'));
}

function placeAt(element: Element, top: number, height: number) {
  element.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: top, width: 10, height });
}

describe('ScrollOverview', () => {
  it('UIC-SCROLL-REGION-5.1 paints range markers scaled to the visible height', () => {
    const { container } = render(
      <Scroller markers={[{ top: 500, height: 10, color: 'red', priority: 0 }]} />,
    );
    const root = strip(container);
    expect(root.style.getPropertyValue('--ui-scroll-overview-image')).toContain('red 50% 52%');
    expect(root.style.height).toBe('100px');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root).not.toHaveAttribute('data-empty');
    expectHooksMatchSpec(container, 'SCROLL-REGION');
  });

  it('UIC-SCROLL-REGION-5.1 paints once a scroll container that mounts later appears', () => {
    const layers = [
      { name: 'markers', markers: [{ top: 500, height: 10, color: 'red', priority: 0 }] },
    ];
    function Late({ isShown }: { isShown: boolean }) {
      const scrollRef = useRef<HTMLDivElement>(null);
      return (
        <>
          <ScrollOverview scrollRef={scrollRef} overviewLayers={layers} />
          {isShown ? (
            <div
              ref={(element) => {
                scrollRef.current = element;
                if (!element) return;
                Object.defineProperty(element, 'clientHeight', { value: 100, configurable: true });
                Object.defineProperty(element, 'scrollHeight', { value: 1000, configurable: true });
              }}
            />
          ) : null}
        </>
      );
    }
    const { container, rerender } = render(<Late isShown={false} />);
    expect(strip(container)).toHaveAttribute('data-empty', 'true');
    rerender(<Late isShown />);
    expect(strip(container).style.getPropertyValue('--ui-scroll-overview-image')).toContain(
      'red 50% 52%',
    );
    expect(strip(container).style.height).toBe('100px');
  });

  it('UIC-SCROLL-REGION-5.1 publishes data-empty with nothing to paint', () => {
    const { container } = render(<Scroller markers={[]} />);
    expect(strip(container)).toHaveAttribute('data-empty', 'true');
    expect(strip(container).style.getPropertyValue('--ui-scroll-overview-image')).toBe('none');
  });

  it('UIC-SCROLL-REGION-5.2 measures element markers and follows them as the content changes', async () => {
    const target = document.createElement('p');
    function WithTarget() {
      return (
        <Scroller markers={[{ element: target, color: 'green', priority: 0 }]}>
          <div ref={(host) => void host?.append(target)} />
        </Scroller>
      );
    }
    placeAt(target, 300, 20);
    const { container } = render(<WithTarget />);
    await waitFor(() =>
      expect(strip(container).style.getPropertyValue('--ui-scroll-overview-image')).toContain(
        'green 30% 32%',
      ),
    );
    placeAt(target, 700, 20);
    await act(async () => target.append('moved'));
    await waitFor(() =>
      expect(strip(container).style.getPropertyValue('--ui-scroll-overview-image')).toContain(
        'green 70% 72%',
      ),
    );
  });

  it('UIC-SCROLL-REGION-5.2 measures element markers in layout pixels under a scaled ancestor', async () => {
    const target = document.createElement('p');
    function Scaled() {
      const scrollRef = useRef<HTMLDivElement>(null);
      return (
        <>
          <div
            ref={(element) => {
              scrollRef.current = element;
              if (!element) return;
              element.append(target);
              // Drawn at half size by an ancestor's scale(0.5), scrolled 200 layout pixels down.
              Object.defineProperties(element, {
                clientHeight: { value: 100, configurable: true },
                offsetHeight: { value: 100, configurable: true },
                offsetWidth: { value: 20, configurable: true },
                scrollHeight: { value: 1000, configurable: true },
                scrollTop: { value: 200, configurable: true },
              });
              element.getBoundingClientRect = () =>
                DOMRect.fromRect({ x: 0, y: 0, width: 10, height: 50 });
            }}
          />
          <ScrollOverview
            scrollRef={scrollRef}
            overviewLayers={[
              { name: 'steps', markers: [{ element: target, color: 'green', priority: 0 }] },
            ]}
          />
        </>
      );
    }
    // 300 layout pixels into the content, 100 below the scrolled viewport's top: 50 viewport pixels.
    placeAt(target, 50, 10);
    const { container } = render(<Scaled />);
    await waitFor(() =>
      expect(strip(container).style.getPropertyValue('--ui-scroll-overview-image')).toContain(
        'green 30% 32%',
      ),
    );
  });

  it('UIC-SCROLL-REGION-5.2 measures again only when the markers change, not for equal inline ones', () => {
    const target = document.createElement('p');
    const measure = vi.fn(() => DOMRect.fromRect({ x: 0, y: 300, width: 10, height: 20 }));
    target.getBoundingClientRect = measure;
    const overview = (color: string) => (
      <Scroller markers={[{ element: target, color, priority: 0 }]}>
        <div ref={(host) => void host?.append(target)} />
      </Scroller>
    );
    const { container, rerender } = render(overview('green'));
    const measured = measure.mock.calls.length;
    expect(measured).toBeGreaterThan(0);
    rerender(overview('green'));
    rerender(overview('green'));
    expect(measure).toHaveBeenCalledTimes(measured);
    rerender(overview('blue'));
    expect(measure.mock.calls.length).toBeGreaterThan(measured);
    expect(strip(container).style.getPropertyValue('--ui-scroll-overview-image')).toContain('blue');
  });

  it('UIC-SCROLL-REGION-5.2 leaves out an element outside the container', () => {
    const outside = document.createElement('p');
    document.body.append(outside);
    placeAt(outside, 300, 20);
    const { container } = render(
      <Scroller markers={[{ element: outside, color: 'green', priority: 0 }]} />,
    );
    expect(strip(container)).toHaveAttribute('data-empty', 'true');
    outside.remove();
  });

  it('UIC-SCROLL-REGION-5.3 scrolls to a pressed marker and reports it as given', async () => {
    const user = userEvent.setup();
    const onMarkerActivate = vi.fn();
    const near = { top: 500, height: 10, color: 'red', priority: 1 };
    const first = { top: 500, height: 10, color: 'blue', priority: 0 };
    const { container } = render(
      <Scroller markers={[near, first]} onMarkerActivate={onMarkerActivate} />,
    );
    const root = strip(container);
    const scroller = htmlElement(root.previousElementSibling);
    scroller.scrollTo = vi.fn() as typeof scroller.scrollTo;
    expect(root).toHaveAttribute('data-interactive', 'true');
    await user.pointer({ keys: '[MouseLeft]', target: root, coords: { clientY: 10 } });
    expect(onMarkerActivate).not.toHaveBeenCalled();
    await user.pointer({ keys: '[MouseLeft]', target: root, coords: { clientY: 50 } });
    expect(scroller.scrollTo).toHaveBeenCalledWith({ top: 500 });
    expect(onMarkerActivate).toHaveBeenCalledWith(first);
  });

  it('UIC-SCROLL-REGION-5.4 draws a thumb that follows the scroll and pages toward a track press', async () => {
    const user = userEvent.setup();
    const { container } = render(<Scroller markers={[]} />);
    const root = strip(container);
    const thumb = requireDefined(root.querySelector<HTMLElement>('.ui-scroll-overview__thumb'));
    const scroller = htmlElement(root.previousElementSibling);
    expect(root).toHaveAttribute('data-scrollable', 'true');
    expect(thumb).not.toHaveAttribute('hidden');
    // 100 of 1000 pixels show: a tenth of the track, but at least 24 pixels.
    expect(thumb.style.height).toBe('24px');
    expect(thumb.style.top).toBe('0px');
    scroller.scrollTop = 900;
    fireEvent.scroll(scroller);
    await waitFor(() => expect(thumb.style.top).toBe('76px'));
    expectHooksMatchSpec(container, 'SCROLL-REGION', { slots: ['ui-scroll-overview__thumb'] });
    scroller.scrollTo = vi.fn() as typeof scroller.scrollTo;
    await user.pointer({ keys: '[MouseLeft]', target: root, coords: { clientY: 10 } });
    expect(scroller.scrollTo).toHaveBeenCalledWith({ top: 800 });
  });

  it('UIC-SCROLL-REGION-5.4 hides the thumb while the content fits', () => {
    const scrollRef = { current: document.createElement('div') };
    const { container } = render(<ScrollOverview scrollRef={scrollRef} />);
    expect(strip(container)).not.toHaveAttribute('data-scrollable');
    expect(container.querySelector('.ui-scroll-overview__thumb')).toHaveAttribute('hidden');
  });
});
