import { render, screen } from '@testing-library/react';
import { Profiler } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resizeEntry, ResizeObserverStub } from '../../../test/observers.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Badge } from './badge.js';

// Every observer made in this file: the badges' shared one lives as long as the window.
const observers: CountingResizeObserver[] = [];

/** The observers watching `label`. */
const watching = (label: Element) => observers.filter(({ targets }) => targets.includes(label));

class CountingResizeObserver extends ResizeObserverStub {
  targets: Element[] = [];

  constructor(callback: ResizeObserverCallback) {
    super(callback);
    observers.push(this);
  }

  override observe(target: Element): void {
    this.targets.push(target);
  }

  override unobserve(target: Element): void {
    this.targets = this.targets.filter((element) => element !== target);
  }

  override disconnect(): void {
    this.targets = [];
  }
}

function Badges({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => <Badge key={index}>{`Ready ${index}`}</Badge>);
}

describe('Badge measuring', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', CountingResizeObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('UIC-BADGE-1.10 watches labels that fit with one shared observer, without measuring or rendering again', () => {
    const style = vi.spyOn(window, 'getComputedStyle');
    const commits: string[] = [];
    render(
      <Profiler id="badges" onRender={(_, phase) => commits.push(phase)}>
        <Badges count={50} />
      </Profiler>,
    );
    expect(commits).toEqual(['mount']);
    const labels = screen.getAllByText(/^Ready/);
    const shared = observers.filter(({ targets }) =>
      labels.every((label) => targets.includes(label)),
    );
    expect(shared).toHaveLength(1);
    expect(style).not.toHaveBeenCalled();
  });

  it('UIC-BADGE-1.10 starts measuring a label once it is cut', () => {
    render(<Badges count={3} />);
    const label = screen.getByText('Ready 1');
    const [shared] = observers.filter(({ targets }) =>
      screen.getAllByText(/^Ready/).every((each) => targets.includes(each)),
    );
    const before = observers.length;
    Object.defineProperty(label, 'scrollWidth', { configurable: true, value: 120 });
    Object.defineProperty(label, 'clientWidth', { configurable: true, value: 40 });
    const observer = requireDefined(shared);
    observer.callback([resizeEntry(label)], observer);
    expect(shared?.targets).not.toContain(label);
    expect(shared?.targets).toContain(screen.getByText('Ready 2'));
    // The cut label is measured by observers of its own now: its host and the host's container.
    expect(observers.length).toBeGreaterThan(before);
  });

  it('UIC-BADGE-1.10 watches nothing with overflow truncate', () => {
    render(
      <>
        <Badge>Watched</Badge>
        <Badge>Also watched</Badge>
        <Badge overflow="truncate">Kept</Badge>
      </>,
    );
    const shared = watching(screen.getByText('Watched')).filter(({ targets }) =>
      targets.includes(screen.getByText('Also watched')),
    );
    expect(shared).toHaveLength(1);
    expect(shared[0]?.targets).not.toContain(screen.getByText('Kept'));
  });

  it('UIC-BADGE-1.11 renders a wrapping label as plain text and watches nothing', () => {
    render(
      <>
        <Badge>Watched</Badge>
        <Badge overflow="wrap">Upload failed: the server refused the file</Badge>
      </>,
    );
    const label = screen.getByText('Upload failed: the server refused the file');
    expect(label).toHaveClass('ui-badge__label');
    expect(label).not.toHaveClass('ui-truncation-tooltip');
    expect(label.closest('.ui-badge')).toHaveAttribute('data-overflow', 'wrap');
    expect(watching(screen.getByText('Watched')).flatMap(({ targets }) => targets)).not.toContain(
      label,
    );
  });
});
