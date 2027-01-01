import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { SeekBar as RootSeekBar } from '../../index.js';
import { SeekBar, type SeekBarProps, seekRange } from './seek-bar.js';

function Bound(
  props: Omit<SeekBarProps, 'value' | 'onChange'> & {
    start: number;
    onMove?: (value: number) => void;
  },
) {
  const { start, onMove, ...rest } = props;
  const [value, setValue] = useState(start);
  return (
    <SeekBar
      {...rest}
      value={value}
      onChange={(next) => {
        setValue(next);
        onMove?.(next);
      }}
    />
  );
}

describe('SeekBar', () => {
  it('UIC-SEEK-BAR-1.1 UIC-SEEK-BAR-1.2 is a slider named by its label that the keys move through a range', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    const { container } = render(
      <Bound label="Playback position" start={40} onMove={onMove} showValue id="seek" />,
    );
    const slider = screen.getByRole('slider', { name: 'Playback position' });
    expect(slider).toHaveValue('40');
    expect(slider).toHaveAttribute('aria-valuetext', '40%');
    expect(container.querySelector('.ui-seek-bar__label')).toHaveTextContent('Playback position');
    expect(container.querySelector('.ui-seek-bar__value')).toHaveTextContent('40%');
    expect(container.querySelector('.ui-seek-bar')).toHaveAttribute('id', 'seek');
    await user.tab();
    expect(slider).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(slider).toHaveValue('41');
    await user.keyboard('{End}');
    expect(slider).toHaveValue('100');
    expect(onMove).toHaveBeenLastCalledWith(100);
    await user.keyboard('{ArrowRight}');
    expect(onMove).toHaveBeenCalledTimes(2);
    expect(RootSeekBar).toBe(SeekBar);
    expectHooksMatchSpec(container, 'SEEK-BAR');
  });

  it('UIC-SEEK-BAR-1.2 picks one of its steps and reads it as a place among them', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Bound label="Frame" start={2} stepCount={10} showLabel={false} />,
    );
    const slider = screen.getByRole('slider', { name: 'Frame' });
    expect(slider).toHaveAttribute('aria-valuetext', '3 of 10');
    expect(slider).toHaveAttribute('max', '9');
    expect(container.querySelector('.ui-seek-bar__header')).not.toBeInTheDocument();
    await user.tab();
    await user.keyboard('{ArrowLeft}');
    expect(slider).toHaveAttribute('aria-valuetext', '2 of 10');
  });

  it('UIC-SEEK-BAR-1.2 reads the position in the words of the caller', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(
      <SeekBar
        ref={ref}
        label="Time"
        value={65}
        maxValue={120}
        onChange={() => undefined}
        formatPosition={(seconds) =>
          `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
        }
      />,
    );
    expect(screen.getByRole('slider', { name: 'Time' })).toHaveAttribute('aria-valuetext', '1:05');
    expect(container.querySelector('.ui-seek-bar')).toBe(ref.current);
  });

  it('UIC-SEEK-BAR-1.1 shows a position out of bounds at the nearest end without writing it back', () => {
    const onChange = vi.fn();
    const { rerender } = render(<SeekBar label="Position" value={250} onChange={onChange} />);
    const slider = screen.getByRole('slider', { name: 'Position' });
    expect(slider).toHaveValue('100');
    rerender(<SeekBar label="Position" value={Number.NaN} onChange={onChange} />);
    expect(slider).toHaveValue('0');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-SEEK-BAR-1.3 a disabled bar, or one with one place, takes no focus', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <SeekBar label="Position" value={0} stepCount={1} onChange={() => undefined} />,
    );
    expect(container.querySelector('.ui-seek-bar')).toHaveAttribute('data-disabled', 'true');
    await user.tab();
    expect(screen.getByRole('slider', { name: 'Position' })).not.toHaveFocus();
    rerender(
      <SeekBar label="Position" value={3} isDisabled size="lg" onChange={() => undefined} />,
    );
    expect(screen.getByRole('slider', { name: 'Position' })).toBeDisabled();
    expect(container.querySelector('.ui-seek-bar')).toHaveAttribute('data-size', 'lg');
    expectHooksMatchSpec(container, 'SEEK-BAR');
  });

  it('UIC-SEEK-BAR-1.1 maps a range wider than the largest number over the whole track', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <SeekBar
        label="Position"
        value={0}
        minValue={-Number.MAX_VALUE}
        maxValue={Number.MAX_VALUE}
        onChange={onChange}
      />,
    );
    const slider = screen.getByRole('slider', { name: 'Position' });
    expect(slider).toHaveValue('0');
    expect(slider).toHaveAttribute('aria-valuetext', '50%');
    const thumb = container.querySelector<HTMLElement>('.ui-seek-bar__thumb');
    expect(thumb?.style.left).toBe('50%');
    const track = container.querySelector<HTMLElement>('.ui-seek-bar__track');
    if (!track) throw new Error('No track');
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 10));
    await user.pointer({
      keys: '[MouseLeft]',
      target: track,
      coords: { clientX: 150, clientY: 5 },
    });
    const [moved] = onChange.mock.lastCall ?? [];
    expect(moved).toBeCloseTo(Number.MAX_VALUE / 2, -300);
    expect(moved).toBeLessThan(Number.MAX_VALUE);
    await user.keyboard('{End}');
    expect(onChange).toHaveBeenLastCalledWith(Number.MAX_VALUE);
  });

  it('UIC-SEEK-BAR-1.1 reads bounds that are no finite number as the progress bar reads them', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Bound label="Position" start={40} minValue={Number.NaN} showValue />,
    );
    const slider = screen.getByRole('slider', { name: 'Position' });
    expect(slider).toHaveAttribute('min', '0');
    expect(slider).toHaveAttribute('max', '100');
    expect(slider).toHaveAttribute('aria-valuetext', '40%');
    expect(container.querySelector('.ui-seek-bar__value')).toHaveTextContent('40%');
    await user.tab();
    expect(slider).toHaveFocus();
  });

  it('UIC-SEEK-BAR-1.3 a bar of no steps is still and names no position', () => {
    const { container, rerender } = render(
      <SeekBar label="Frame" value={0} stepCount={0} showValue onChange={() => undefined} />,
    );
    const slider = screen.getByRole('slider', { name: 'Frame' });
    expect(slider).toHaveAttribute('aria-valuetext', '0 of 0');
    expect(container.querySelector('.ui-seek-bar__value')).toHaveTextContent('0 of 0');
    expect(container.querySelector('.ui-seek-bar')).toHaveAttribute('data-disabled', 'true');
    rerender(<SeekBar label="Frame" value={0} stepCount={Number.NaN} onChange={() => undefined} />);
    expect(slider).toHaveAttribute('aria-valuetext', '0 of 0');
  });

  it('UIC-SEEK-BAR-1.1 moves in a range of its bounds or steps', () => {
    expect(seekRange({ stepCount: 4 })).toEqual({ minValue: 0, maxValue: 3, step: 1 });
    expect(seekRange({ minValue: 10, maxValue: 30 })).toEqual({
      minValue: 10,
      maxValue: 30,
      step: 1,
    });
    expect(seekRange({ minValue: 5, maxValue: 5 })).toEqual({ minValue: 5, maxValue: 5, step: 1 });
    expect(seekRange({ maxValue: 10, step: 2 })).toEqual({ minValue: 0, maxValue: 10, step: 2 });
  });
});
