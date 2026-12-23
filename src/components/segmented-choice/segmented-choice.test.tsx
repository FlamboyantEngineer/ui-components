import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { inShadow, ShadowHost, shadowRootOf } from '../../../test/shadow-fixtures.js';
import { DragHandleGlyph, FitPageGlyph, SortAscendingGlyph } from '../../core/glyphs.js';
import { I18nProvider } from '../../primitives/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import { SegmentedChoice, type SegmentedChoiceOption } from './segmented-choice.js';

const views: SegmentedChoiceOption<string>[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

beforeAll(() => {
  // React Aria's selection indicator waits for animations, which jsdom does not implement.
  if (typeof Element.prototype.getAnimations !== 'function') {
    Element.prototype.getAnimations = () => [];
  }
});

function Setting() {
  const inherited = 'day';
  const [explicit, setExplicit] = useState<string | null>(null);
  return (
    <SegmentedChoice
      aria-label="View"
      options={views}
      value={explicit ?? inherited}
      isInherited={explicit === null}
      isClearable
      onChange={setExplicit}
    />
  );
}

const withIcons = (icon: boolean): SegmentedChoiceOption[] => [
  { id: 'day', label: 'Day', icon: icon ? SortAscendingGlyph : undefined },
  { id: 'week', label: 'Week', icon: FitPageGlyph },
  { id: 'month', label: 'Month', isDisabled: true },
];

const draw = (iconOnly: boolean, icon = true) => (
  <SegmentedChoice
    aria-label="View"
    options={withIcons(icon)}
    iconOnly={iconOnly}
    defaultValue="day"
  />
);

describe('SegmentedChoice', () => {
  it('UIC-SEGMENTED-CHOICE-1.6 reads no layout when picked choices unmount', () => {
    const groups = Array.from({ length: 200 }, (_, index) => (
      <SegmentedChoice
        key={index}
        aria-label={`View ${index}`}
        options={views}
        defaultValue="week"
      />
    ));
    const { unmount } = render(<>{groups}</>);
    const style = vi.spyOn(window, 'getComputedStyle');
    const box = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    unmount();
    expect(style).not.toHaveBeenCalled();
    expect(box).not.toHaveBeenCalled();
    style.mockRestore();
    box.mockRestore();
  });

  it('UIC-SEGMENTED-CHOICE-1.6 measures the indicator it leaves so the next one slides', async () => {
    const user = userEvent.setup();
    render(<SegmentedChoice aria-label="View" options={views} defaultValue="day" />);
    const style = vi.spyOn(window, 'getComputedStyle');
    await user.click(screen.getByRole('radio', { name: 'Month' }));
    const indicators = style.mock.calls.filter(([element]) =>
      element.classList.contains('ui-segmented-choice__indicator'),
    );
    style.mockRestore();
    expect(indicators.length).toBeGreaterThan(0);
    expect(document.querySelector('[data-exiting]')).toBeNull();
  });

  it('UIC-SEGMENTED-CHOICE-1.1 renders one named segment per option and marks the value', () => {
    const { container } = render(
      <SegmentedChoice aria-label="View" options={views} value="week" />,
    );
    const group = screen.getByRole('radiogroup', { name: 'View' });
    const segments = screen.getAllByRole('radio');
    expect(segments.map((segment) => segment.textContent)).toEqual(['Day', 'Week', 'Month']);
    for (const segment of segments) {
      expect(segment.tagName).toBe('BUTTON');
      expect(segment).toHaveClass('ui-segmented-choice__segment');
    }
    expect(screen.getByRole('radio', { name: 'Week' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveAttribute('data-selected', 'true');
    expect(screen.getByRole('radio', { name: 'Day' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Month' })).toHaveAttribute('data-value', 'month');
    expect(group).not.toHaveAttribute('data-inherited');
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE', { slots: ['segment', 'label'] });
  });

  it('UIC-SEGMENTED-CHOICE-1.1 reports picks and selects them when uncontrolled', async () => {
    const onChange = vi.fn();
    render(
      <SegmentedChoice aria-label="View" options={views} defaultValue="day" onChange={onChange} />,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(onChange).toHaveBeenLastCalledWith('month');
    expect(screen.getByRole('radio', { name: 'Month' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Day' })).not.toBeChecked();
  });

  it('UIC-SEGMENTED-CHOICE-1.1 keeps numeric ids as numbers and submits them as text', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <form>
        <SegmentedChoice
          aria-label="Columns"
          name="columns"
          options={[
            { id: 1, label: 'One' },
            { id: 2, label: 'Two' },
            { id: 3, label: 'Three' },
          ]}
          defaultValue={1}
          onChange={onChange}
        />
      </form>,
    );
    await user.click(screen.getByRole('radio', { name: 'Two' }));
    expect(onChange).toHaveBeenLastCalledWith(2);
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith(3);
    const form = container.querySelector('form') ?? undefined;
    expect(form).toBeDefined();
    expect(new FormData(form).getAll('columns')).toEqual(['3']);
  });

  it('UIC-SEGMENTED-CHOICE-1.1 follows the controlled value and selects nothing for null', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <SegmentedChoice aria-label="View" options={views} value={null} onChange={onChange} />,
    );
    for (const segment of screen.getAllByRole('radio')) {
      expect(segment).toHaveAttribute('aria-checked', 'false');
    }
    await userEvent.click(screen.getByRole('radio', { name: 'Day' }));
    expect(onChange).toHaveBeenCalledWith('day');
    expect(screen.getByRole('radio', { name: 'Day' })).not.toBeChecked();
    rerender(<SegmentedChoice aria-label="View" options={views} value="day" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();
  });

  it('UIC-SEGMENTED-CHOICE-1.2 draws decorative icons and names segments by label alone', () => {
    const { container } = render(
      <SegmentedChoice
        aria-label="Order"
        value="up"
        options={[
          { id: 'up', label: 'Ascending', icon: SortAscendingGlyph },
          { id: 'down', label: 'Descending', icon: <svg className="custom-glyph" /> },
          { id: 'none', label: 'Unsorted' },
        ]}
      />,
    );
    const up = screen.getByRole('radio', { name: 'Ascending' });
    const icon = up.querySelector('.ui-segmented-choice__icon');
    expect(icon).toHaveClass('ui-icon');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('data-size', 'md');
    expect(container.querySelector('.custom-glyph')?.parentElement).toHaveClass(
      'ui-segmented-choice__icon',
    );
    const unsorted = screen.getByRole('radio', { name: 'Unsorted' });
    expect(unsorted.querySelector('.ui-segmented-choice__icon')).toBeNull();
    expect(container.querySelector('[role="img"]')).toBeNull();
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE', {
      slots: ['segment', 'indicator', 'icon', 'label'],
    });
  });

  it('UIC-SEGMENTED-CHOICE-1.3 publishes size, sizing and label text with defaults', () => {
    const { container, rerender } = render(<SegmentedChoice aria-label="View" options={views} />);
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('data-size', 'md');
    expect(group).toHaveAttribute('data-sizing', 'equal');
    expect(container.querySelector('.ui-segmented-choice__label')).toHaveAttribute(
      'data-label',
      'Day',
    );
    for (const size of ['sm', 'md', 'lg'] as const) {
      for (const sizing of ['equal', 'content'] as const) {
        rerender(<SegmentedChoice aria-label="View" options={views} size={size} sizing={sizing} />);
        expect(group).toHaveAttribute('data-size', size);
        expect(group).toHaveAttribute('data-sizing', sizing);
        expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');
      }
    }
  });

  it('UIC-SEGMENTED-CHOICE-1.11 publishes the variant with its default', () => {
    const { container, rerender } = render(<SegmentedChoice aria-label="View" options={views} />);
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('data-variant', 'default');
    rerender(<SegmentedChoice aria-label="View" options={views} variant="outline" />);
    expect(group).toHaveAttribute('data-variant', 'outline');
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');
  });

  it('UIC-SEGMENTED-CHOICE-1.12 publishes the spacing, joined by default in either variant', () => {
    const { container, rerender } = render(<SegmentedChoice aria-label="View" options={views} />);
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('data-spacing', 'joined');
    rerender(<SegmentedChoice aria-label="View" options={views} variant="outline" />);
    expect(group).toHaveAttribute('data-spacing', 'joined');
    rerender(
      <SegmentedChoice aria-label="View" options={views} variant="outline" spacing="spaced" />,
    );
    expect(group).toHaveAttribute('data-spacing', 'spaced');
    rerender(<SegmentedChoice aria-label="View" options={views} spacing="spaced" />);
    expect(group).toHaveAttribute('data-spacing', 'spaced');
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');
  });

  it('UIC-SEGMENTED-CHOICE-2.1 takes the arrows across its orientation in a single choice', async () => {
    const onChange = vi.fn();
    render(<SegmentedChoice aria-label="View" options={views} onChange={onChange} />);
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveFocus();
    // The page would scroll by an arrow the choice lets through.
    const passed: boolean[] = [];
    const record = (event: KeyboardEvent) => passed.push(!event.defaultPrevented);
    document.addEventListener('keydown', record);
    await userEvent.keyboard('{ArrowDown}');
    document.removeEventListener('keydown', record);
    expect(passed).toEqual([false]);
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith('week');
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith('day');
  });

  it('UIC-SEGMENTED-CHOICE-2.1 takes Left and Right in a vertical single choice', async () => {
    render(<SegmentedChoice aria-label="View" options={views} orientation="vertical" />);
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Week' })).toBeChecked();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();
  });

  it('UIC-SEGMENTED-CHOICE-1.4 lays out vertically and moves focus with the vertical arrows', async () => {
    const { container } = render(
      <SegmentedChoice aria-label="View" options={views} orientation="vertical" />,
    );
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('data-orientation', 'vertical');
    expect(group).toHaveAttribute('aria-orientation', 'vertical');
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveFocus();
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');
  });

  it('UIC-SEGMENTED-CHOICE-1.5 appends the caller class and forwards id, ref, aria and data attributes', () => {
    const ref = { current: null as HTMLDivElement | null };
    render(
      <>
        <p id="hint">Applies to every page</p>
        <SegmentedChoice
          aria-label="View"
          aria-describedby="hint"
          options={views}
          className="caller"
          id="view"
          ref={ref}
          data-sample="probe"
          data-size="caller"
        />
      </>,
    );
    const group = screen.getByRole('radiogroup', { name: 'View' });
    expect(group).toHaveClass('ui-segmented-choice', 'caller');
    expect(group).toHaveAttribute('id', 'view');
    expect(group).toHaveAttribute('data-size', 'md');
    expect(group).toHaveAttribute('data-sample', 'probe');
    expect(group).toHaveAccessibleDescription('Applies to every page');
    expect(ref.current).toBe(group);
    expectHooksMatchSpec(document.body, 'SEGMENTED-CHOICE', { callerAttributes: ['data-sample'] });
  });

  it('UIC-SEGMENTED-CHOICE-2.1 is one tab stop whose arrow keys pick, as a radio group', async () => {
    const onChange = vi.fn();
    render(
      <>
        <button type="button">Before</button>
        <SegmentedChoice aria-label="View" options={views} defaultValue="day" onChange={onChange} />
        <button type="button">After</button>
      </>,
    );
    screen.getByRole('button', { name: 'Before' }).focus();
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Week' })).toBeChecked();
    expect(onChange).toHaveBeenCalledExactlyOnceWith('week');
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith('month');
    // Space or Enter on the picked segment, and an arrow past the last one, change nothing.
    await userEvent.keyboard(' {Enter}{ArrowRight}');
    expect(onChange).toHaveBeenCalledTimes(2);
    await userEvent.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith('week');
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('UIC-SEGMENTED-CHOICE-2.1 moves focus only with the arrows of a multiple choice, and reads only while read-only', async () => {
    const onChange = vi.fn();
    const { unmount } = render(
      <SegmentedChoice
        aria-label="Days"
        selectionMode="multiple"
        options={views}
        defaultValue={['day']}
        onChange={onChange}
      />,
    );
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Week' })).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard(' ');
    expect(onChange).toHaveBeenLastCalledWith(['day', 'week']);
    unmount();

    onChange.mockClear();
    render(
      <SegmentedChoice
        aria-label="View"
        options={views}
        value="day"
        isReadOnly
        onChange={onChange}
      />,
    );
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-SEGMENTED-CHOICE-2.1 enters a single choice on its picked segment, and a multiple one on the first', async () => {
    const { unmount } = render(
      <SegmentedChoice aria-label="View" options={views} defaultValue="month" />,
    );
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'Month' })).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Week' })).toBeChecked();
    await userEvent.tab({ shift: true });
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveFocus();
    unmount();

    render(
      <SegmentedChoice
        aria-label="Days"
        selectionMode="multiple"
        options={views}
        defaultValue={['month']}
      />,
    );
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Day' })).toHaveFocus();
  });

  it('UIC-SEGMENTED-CHOICE-2.1 mirrors the arrow keys in right-to-left locales', async () => {
    render(
      <I18nProvider locale="ar-EG">
        <SegmentedChoice aria-label="View" options={views} />
      </I18nProvider>,
    );
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveFocus();
  });

  it('UIC-SEGMENTED-CHOICE-2.2 keeps, clears or confirms the value when the selected segment is picked again', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <SegmentedChoice aria-label="View" options={views} value="week" onChange={onChange} />,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Week' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Week' })).toBeChecked();

    rerender(
      <SegmentedChoice
        aria-label="View"
        options={views}
        value="week"
        isClearable
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Week' }));
    expect(onChange).toHaveBeenLastCalledWith(null);

    rerender(
      <SegmentedChoice
        aria-label="View"
        options={views}
        value="week"
        isClearable
        isInherited
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Week' }));
    expect(onChange).toHaveBeenLastCalledWith('week');
  });

  it('UIC-SEGMENTED-CHOICE-2.2 UIC-SEGMENTED-CHOICE-2.3 overrides an inherited value and clears back to it', async () => {
    const { container } = render(<Setting />);
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('data-inherited', 'true');
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveAttribute('data-selected', 'true');
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');

    await userEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(group).not.toHaveAttribute('data-inherited');
    expect(screen.getByRole('radio', { name: 'Month' })).toBeChecked();

    await userEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(group).toHaveAttribute('data-inherited', 'true');
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();

    await userEvent.click(screen.getByRole('radio', { name: 'Day' }));
    expect(group).not.toHaveAttribute('data-inherited');
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();
  });

  it('UIC-SEGMENTED-CHOICE-3.1 disables the whole group or single segments that arrows skip', async () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <SegmentedChoice
        aria-label="View"
        options={views}
        value="day"
        isDisabled
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('radiogroup')).toHaveAttribute('data-disabled', 'true');
    for (const segment of screen.getAllByRole('radio')) {
      expect(segment).toBeDisabled();
      expect(segment).toHaveAttribute('data-disabled', 'true');
    }
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');

    rerender(
      <SegmentedChoice
        aria-label="View"
        options={[
          requireDefined(views[0]),
          { ...requireDefined(views[1]), isDisabled: true },
          requireDefined(views[2]),
        ]}
        value="day"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('radio', { name: 'Week' })).toBeDisabled();
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Month' })).toHaveFocus();
    expect(onChange).toHaveBeenCalledExactlyOnceWith('month');
    onChange.mockClear();
    await userEvent.click(screen.getByRole('radio', { name: 'Week' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-SEGMENTED-CHOICE-3.2 keeps read-only segments focusable and ignores picks', async () => {
    const onChange = vi.fn();
    const { container } = render(
      <SegmentedChoice
        aria-label="View"
        options={views}
        defaultValue="week"
        isReadOnly
        onChange={onChange}
      />,
    );
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-readonly', 'true');
    expect(group).toHaveAttribute('data-readonly', 'true');
    const day = screen.getByRole('radio', { name: 'Day' });
    expect(day).toBeEnabled();
    await userEvent.click(day);
    expect(day).toHaveFocus();
    await userEvent.keyboard(' ');
    await userEvent.keyboard('{Enter}');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Week' })).toBeChecked();
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');
  });

  it('UIC-SEGMENTED-CHOICE-3.2 leaves aria-readonly off a read-only multiple selection', async () => {
    const onChange = vi.fn();
    render(
      <SegmentedChoice
        aria-label="Text style"
        selectionMode="multiple"
        options={[
          { id: 'bold', label: 'Bold' },
          { id: 'italic', label: 'Italic' },
        ]}
        defaultValue={['bold']}
        isReadOnly
        isInvalid
        onChange={onChange}
      />,
    );
    const toolbar = screen.getByRole('toolbar', { name: 'Text style' });
    expect(toolbar).not.toHaveAttribute('aria-readonly');
    expect(toolbar).toHaveAttribute('data-readonly', 'true');
    expect(toolbar).toHaveAttribute('aria-invalid', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Italic' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('UIC-SEGMENTED-CHOICE-3.3 marks an invalid group', () => {
    const { container } = render(<SegmentedChoice aria-label="View" options={views} isInvalid />);
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(group).toHaveAttribute('data-invalid', 'true');
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');
  });

  it('UIC-SEGMENTED-CHOICE-3.4 publishes hover, press and keyboard focus states', async () => {
    const { container } = render(<SegmentedChoice aria-label="View" options={views} />);
    const day = screen.getByRole('radio', { name: 'Day' });
    await userEvent.hover(day);
    expect(day).toHaveAttribute('data-hovered', 'true');
    await userEvent.pointer({ keys: '[MouseLeft>]', target: day });
    expect(day).toHaveAttribute('data-pressed', 'true');
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');
    await userEvent.pointer({ keys: '[/MouseLeft]', target: day });
    await userEvent.unhover(day);
    day.blur();
    await userEvent.tab();
    expect(day).toHaveAttribute('data-focus-visible', 'true');
    expect(day).toHaveAttribute('data-focused', 'true');
    expectHooksMatchSpec(container, 'SEGMENTED-CHOICE');
  });

  it('UIC-SEGMENTED-CHOICE-1.6 draws the selection indicator in the selected segment', async () => {
    render(<SegmentedChoice aria-label="View" options={views} defaultValue="day" />);
    const day = screen.getByRole('radio', { name: 'Day' });
    expect(day.querySelector('.ui-segmented-choice__indicator')).not.toBeNull();
    expect(document.querySelectorAll('.ui-segmented-choice__indicator')).toHaveLength(1);
    await userEvent.click(screen.getByRole('radio', { name: 'Month' }));
    await act(async () => {
      await Promise.resolve();
    });
    const month = screen.getByRole('radio', { name: 'Month' });
    expect(month.querySelector('.ui-segmented-choice__indicator')).not.toBeNull();
    expectHooksMatchSpec(document.body, 'SEGMENTED-CHOICE', {
      slots: ['segment', 'indicator', 'label'],
    });
  });

  it('UIC-SEGMENTED-CHOICE-1.7 keeps the label of an icon-only segment whose icon is null or false', () => {
    render(
      <SegmentedChoice
        aria-label="Layout"
        iconOnly
        options={[
          { id: 'list', label: 'List view', icon: null },
          { id: 'grid', label: 'Grid view', icon: false },
        ]}
        defaultValue="list"
      />,
    );
    for (const name of ['List view', 'Grid view']) {
      const segment = screen.getByRole('radio', { name });
      expect(segment).not.toHaveAttribute('aria-label');
      expect(segment.querySelector('.ui-segmented-choice__label')).toHaveTextContent(name);
    }
  });

  it('UIC-SEGMENTED-CHOICE-1.7 names icon-only segments by label and shows it in a tooltip', async () => {
    const user = userEvent.setup();
    render(
      <SegmentedChoice
        aria-label="Alignment"
        iconOnly
        options={[
          { id: 'list', label: 'List view', icon: DragHandleGlyph },
          { id: 'grid', label: 'Grid view', icon: FitPageGlyph },
        ]}
        defaultValue="list"
      />,
    );
    const group = screen.getByRole('radiogroup', { name: 'Alignment' });
    expect(group).toHaveAttribute('data-icon-only', 'true');
    const list = screen.getByRole('radio', { name: 'List view' });
    expect(list).toHaveAttribute('aria-label', 'List view');
    expect(list.querySelector('.ui-segmented-choice__label')).toBeNull();
    expect(list.querySelector('.ui-segmented-choice__icon')).not.toBeNull();
    await user.tab();
    expect(list).toHaveFocus();
    expect(screen.getByRole('tooltip')).toHaveTextContent('List view');
    expect(list).toHaveAccessibleDescription('');
    expectHooksMatchSpec(group, 'SEGMENTED-CHOICE', { slots: ['segment', 'indicator', 'icon'] });
  });

  it('UIC-SEGMENTED-CHOICE-1.8 renders the group through the caller element', () => {
    render(
      <SegmentedChoice
        aria-label="View"
        options={views}
        isReadOnly
        orientation="vertical"
        render={(props, state) => (
          <div {...props} data-swapped="yes" data-laid-out={state.orientation} />
        )}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: 'View' });
    expect(group).toHaveAttribute('data-swapped', 'yes');
    expect(group).toHaveAttribute('data-laid-out', 'vertical');
    expect(group).toHaveAttribute('aria-readonly', 'true');
    expect(group).toHaveClass('ui-segmented-choice');
  });

  it('UIC-SEGMENTED-CHOICE-2.4 presses several segments and reports them in option order', async () => {
    const onChange = vi.fn();
    render(
      <SegmentedChoice
        aria-label="Text style"
        selectionMode="multiple"
        options={[
          { id: 'bold', label: 'Bold' },
          { id: 'italic', label: 'Italic' },
          { id: 'underline', label: 'Underline' },
        ]}
        defaultValue={['underline']}
        onChange={onChange}
      />,
    );
    const group = screen.getByRole('toolbar', { name: 'Text style' });
    expect(group).toHaveAttribute('data-selection-mode', 'multiple');
    const bold = screen.getByRole('button', { name: 'Bold' });
    expect(bold).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Underline' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(bold);
    expect(onChange).toHaveBeenLastCalledWith(['bold', 'underline']);
    expect(bold).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Underline' }));
    expect(onChange).toHaveBeenLastCalledWith(['bold']);
    expectHooksMatchSpec(document.body, 'SEGMENTED-CHOICE', { slots: ['segment', 'label'] });
  });

  it('UIC-SEGMENTED-CHOICE-2.5 submits the selected values with a form', async () => {
    const { container, rerender } = render(
      <form>
        <SegmentedChoice aria-label="View" name="view" options={views} defaultValue="week" />
        <SegmentedChoice
          aria-label="Days"
          name="days"
          selectionMode="multiple"
          options={views}
          defaultValue={['day', 'month']}
        />
      </form>,
    );
    const form = elementOf(container.querySelector('form'), 'HTMLFormElement');
    expect(new FormData(form).getAll('view')).toEqual(['week']);
    expect(new FormData(form).getAll('days')).toEqual(['day', 'month']);
    await userEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(new FormData(form).getAll('view')).toEqual(['month']);
    rerender(
      <form>
        <SegmentedChoice aria-label="View" name="view" options={views} value="day" isDisabled />
      </form>,
    );
    expect(new FormData(form).getAll('view')).toEqual([]);
  });

  it('UIC-SEGMENTED-CHOICE-2.7 puts back the defaults on a native reset, unless it is cancelled', async () => {
    const user = userEvent.setup();
    let isCancelling = false;
    const { container } = render(
      <form onReset={(event) => isCancelling && event.preventDefault()}>
        <SegmentedChoice aria-label="View" name="view" options={views} defaultValue="day" />
        <SegmentedChoice aria-label="Filter" name="filter" options={views} isClearable />
        <SegmentedChoice
          aria-label="Days"
          name="days"
          selectionMode="multiple"
          options={views}
          defaultValue={[]}
        />
        <button type="reset">Reset</button>
      </form>,
    );
    const form = elementOf(container.querySelector('form'), 'HTMLFormElement');
    const data = () =>
      [...new FormData(form).entries()].map(([key, value]) => `${key}=${String(value)}`);
    const view = screen.getByRole('radiogroup', { name: 'View' });
    const filter = screen.getByRole('radiogroup', { name: 'Filter' });
    await user.click(within(view).getByRole('radio', { name: 'Week' }));
    await user.click(within(filter).getByRole('radio', { name: 'Month' }));
    await user.click(screen.getByRole('button', { name: 'Day' }));
    expect(data()).toEqual(['view=week', 'filter=month', 'days=day']);

    isCancelling = true;
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await act(
      async () =>
        new Promise((resolve) => {
          setTimeout(resolve, 0);
        }),
    );
    expect(data()).toEqual(['view=week', 'filter=month', 'days=day']);

    isCancelling = false;
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(data()).toEqual(['view=day']));
    expect(within(view).getByRole('radio', { name: 'Day' })).toBeChecked();
    expect(within(filter).getByRole('radio', { name: 'Month' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Day' })).toHaveAttribute('aria-pressed', 'false');

    await user.click(within(view).getByRole('radio', { name: 'Month' }));
    act(() => form.reset());
    await waitFor(() => expect(data()).toEqual(['view=day']));
  });

  it('UIC-SEGMENTED-CHOICE-2.7 puts back its default on the reset of a form inside a shadow root', async () => {
    render(
      <ShadowHost name="panel">
        <form>
          <SegmentedChoice aria-label="View" name="view" options={views} defaultValue="day" />
        </form>
      </ShadowHost>,
    );
    const form = elementOf(shadowRootOf('panel').querySelector('form'), 'HTMLFormElement');
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event's pointer does not reach a React input inside a shadow root
    fireEvent.click(inShadow('panel').getByRole('radio', { name: 'Week' }));
    expect(new FormData(form).get('view')).toBe('week');
    act(() => form.reset());
    await waitFor(() => expect(new FormData(form).get('view')).toBe('day'));
    expect(inShadow('panel').getByRole('radio', { name: 'Day' })).toBeChecked();
  });

  it('UIC-SEGMENTED-CHOICE-2.6 UIC-SEGMENTED-CHOICE-2.7 drops a pending change on a reset and reports a controlled reset', async () => {
    const user = userEvent.setup();
    let settle!: () => void;
    const onChange = vi.fn((next: string | null) =>
      next === 'week'
        ? new Promise<void>((resolve) => {
            settle = resolve;
          })
        : undefined,
    );
    function Controlled() {
      const [view, setView] = useState<string | null>('day');
      return (
        <SegmentedChoice
          aria-label="Shown"
          name="shown"
          options={views}
          value={view}
          onChange={(next) => setView(next)}
        />
      );
    }
    const { container } = render(
      <form>
        <SegmentedChoice
          aria-label="View"
          name="view"
          options={views}
          defaultValue="day"
          onChange={onChange}
        />
        <Controlled />
      </form>,
    );
    const form = elementOf(container.querySelector('form'), 'HTMLFormElement');
    const view = screen.getByRole('radiogroup', { name: 'View' });
    const shown = screen.getByRole('radiogroup', { name: 'Shown' });
    await user.click(within(view).getByRole('radio', { name: 'Week' }));
    expect(view).toHaveAttribute('data-pending', 'true');
    await user.click(within(shown).getByRole('radio', { name: 'Month' }));
    act(() => form.reset());
    await waitFor(() => expect(view).not.toHaveAttribute('data-pending'));
    // The pending change never took effect, so the reset has nothing to report.
    expect(onChange).toHaveBeenCalledExactlyOnceWith('week');
    await act(async () => settle());
    expect(within(view).getByRole('radio', { name: 'Day' })).toBeChecked();
    expect(within(shown).getByRole('radio', { name: 'Day' })).toBeChecked();
    expect(new FormData(form).getAll('view')).toEqual(['day']);
    expect(new FormData(form).getAll('shown')).toEqual(['day']);
  });

  it('UIC-SEGMENTED-CHOICE-1.7 keeps each segment and its focus as icon-only presentation changes', async () => {
    const user = userEvent.setup();
    const { rerender } = render(draw(false));
    await user.tab();
    const day = screen.getByRole('radio', { name: 'Day' });
    expect(day).toHaveFocus();
    expect(day).not.toHaveAttribute('aria-describedby');

    rerender(draw(true));
    expect(screen.getByRole('radio', { name: 'Day' })).toBe(day);
    expect(day).toHaveFocus();
    expect(day).toHaveAccessibleDescription('');
    // A segment without an icon keeps its label; a disabled one stays disabled.
    expect(screen.getByRole('radio', { name: 'Month' })).toHaveTextContent('Month');
    expect(screen.getByRole('radio', { name: 'Month' })).toBeDisabled();

    // The icon leaves and comes back while icon-only.
    rerender(draw(true, false));
    expect(screen.getByRole('radio', { name: 'Day' })).toBe(day);
    expect(day).toHaveTextContent('Day');
    rerender(draw(true));
    rerender(draw(false));
    expect(screen.getByRole('radio', { name: 'Day' })).toBe(day);
    expect(day).toHaveFocus();
    expect(day).toBeChecked();

    // Roving focus and selection still work.
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveFocus();
    await user.keyboard(' ');
    expect(screen.getByRole('radio', { name: 'Week' })).toBeChecked();
  });

  it('UIC-SEGMENTED-CHOICE-1.10 folds to icons while the labels do not fit the parent, and unfolds when it widens', async () => {
    const iconViews: SegmentedChoiceOption<string>[] = [
      { id: 'sort', label: 'Sort', icon: SortAscendingGlyph },
      { id: 'fit', label: 'Fit', icon: FitPageGlyph },
    ];
    let room = 300;
    const widths = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.dataset.host === 'row' ? room : 0;
      });
    const content = vi
      .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        if (!this.classList.contains('ui-segmented-choice')) return 0;
        return this.hasAttribute('data-icon-only') ? 60 : 200;
      });
    try {
      const { container, rerender } = render(
        <div data-host="row">
          <SegmentedChoice aria-label="Tools" options={iconViews} value="sort" iconOnly="auto" />
        </div>,
      );
      const group = requireDefined(container.querySelector<HTMLElement>('.ui-segmented-choice'));
      expect(group).not.toHaveAttribute('data-icon-only');
      expect(screen.getByRole('radio', { name: 'Sort' })).toHaveTextContent('Sort');
      room = 120;
      rerender(
        <div data-host="row">
          <SegmentedChoice aria-label="Tools" options={iconViews} value="sort" iconOnly="auto" />
        </div>,
      );
      await waitFor(() => expect(group).toHaveAttribute('data-icon-only', 'true'));
      const sort = screen.getByRole('radio', { name: 'Sort' });
      expect(sort).toHaveAttribute('aria-label', 'Sort');
      expect(sort.querySelector('.ui-segmented-choice__label')).toBeNull();
      // Wider, but not yet as wide as the labels needed: still icons.
      room = 180;
      rerender(
        <div data-host="row">
          <SegmentedChoice aria-label="Tools" options={iconViews} value="sort" iconOnly="auto" />
        </div>,
      );
      expect(group).toHaveAttribute('data-icon-only', 'true');
      room = 220;
      rerender(
        <div data-host="row">
          <SegmentedChoice aria-label="Tools" options={iconViews} value="sort" iconOnly="auto" />
        </div>,
      );
      await waitFor(() => expect(group).not.toHaveAttribute('data-icon-only'));
      expect(screen.getByRole('radio', { name: 'Sort' })).toBe(sort);
      // An option without an icon keeps every label.
      room = 100;
      rerender(
        <div data-host="row">
          <SegmentedChoice
            aria-label="Tools"
            options={[...iconViews, { id: 'plain', label: 'Plain' }]}
            value="sort"
            iconOnly="auto"
          />
        </div>,
      );
      expect(group).not.toHaveAttribute('data-icon-only');
    } finally {
      widths.mockRestore();
      content.mockRestore();
    }
  });

  it('UIC-SEGMENTED-CHOICE-1.10 shows its labels again once shorter ones or a loaded font fit the same room', async () => {
    let letterWidth = 20;
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.dataset.host === 'row' ? 120 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.matches('.ui-segmented-choice') ? this.textContent.length * letterWidth : 0;
    });
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
    const choice = (first: string) => (
      <div data-host="row">
        <SegmentedChoice
          aria-label="Tools"
          options={[
            { id: 'sort', label: first, icon: SortAscendingGlyph },
            { id: 'fit', label: 'Fit', icon: FitPageGlyph },
          ]}
          value="sort"
          iconOnly="auto"
        />
      </div>
    );
    try {
      const { rerender } = render(choice('Ascending'));
      const group = screen.getByRole('radiogroup', { name: 'Tools' });
      expect(group).toHaveAttribute('data-icon-only', 'true');
      rerender(choice('Up'));
      expect(group).not.toHaveAttribute('data-icon-only');
      expect(screen.getByRole('radio', { name: 'Up' })).toHaveTextContent('Up');
      // Another label that is still too long stays an icon.
      rerender(choice('Ascending'));
      rerender(choice('Descending'));
      expect(group).toHaveAttribute('data-icon-only', 'true');
      letterWidth = 5;
      act(() => {
        fonts.dispatchEvent(new Event('loadingdone'));
      });
      expect(group).not.toHaveAttribute('data-icon-only');
      letterWidth = 20;
      act(() => {
        fonts.dispatchEvent(new Event('loadingdone'));
      });
      expect(group).toHaveAttribute('data-icon-only', 'true');
    } finally {
      Reflect.deleteProperty(document, 'fonts');
    }
  });
});
