import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { recordIntersections } from '../../../test/observers.js';
import type { Key } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';
import {
  CompletionList,
  type CompletionListItem,
  type CompletionListProps,
  getCompletionOptionId,
} from './completion-list.js';

const people: CompletionListItem[] = [
  { id: 'maria', label: 'Maria Santos', description: 'Design', kind: 'person' },
  { id: 'jon', label: 'Jon Berg', documentation: 'Field research, Oslo office.' },
  { id: 'team a', label: 'Team A', kind: 'group' },
];

type HarnessProps = Partial<Omit<CompletionListProps, 'anchorRef'>>;

/** An editor stand-in that keeps focus while the list shows. */
function Harness(props: HarnessProps) {
  const anchorRef = useRef<HTMLInputElement>(null);
  const [activeKey, setActiveKey] = useState<Key | null>('maria');
  return (
    <>
      <input ref={anchorRef} aria-label="Message" />
      <CompletionList
        id="people"
        isOpen
        anchorRef={anchorRef}
        items={people}
        activeKey={activeKey}
        onActiveKeyChange={setActiveKey}
        onAction={() => undefined}
        {...props}
      />
    </>
  );
}

/** An editor stand-in that draws its caret marker in a mirror layer beside the focused control. */
function MirrorHarness({ onOpenChange }: Pick<CompletionListProps, 'onOpenChange'>) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  return (
    <section aria-label="Editor">
      <section aria-label="Mirror">
        <span ref={anchorRef} />
      </section>
      <textarea aria-label="Source" />
      <CompletionList
        id="people"
        isOpen
        onOpenChange={onOpenChange}
        anchorRef={anchorRef}
        items={people}
        activeKey="maria"
        onAction={() => undefined}
      />
    </section>
  );
}

/** The stand-ins of the options away from the view. */
const windows = () => document.querySelectorAll('.ui-completion-list__window');

describe('CompletionList', () => {
  it('UIC-COMPLETION-LIST-1.2 keeps numeric and text keys distinct through reordering', async () => {
    const items = [
      { id: 1, label: 'Numeric' },
      { id: '1', label: 'Textual' },
    ];
    const { rerender } = render(<Harness items={items} activeKey="1" />);
    const numeric = await screen.findByRole('option', { name: 'Numeric' });
    const textual = screen.getByRole('option', { name: 'Textual' });
    expect(numeric.id).not.toBe(textual.id);
    expect(getCompletionOptionId('people', 'with space')).not.toMatch(/\s/);
    expect(getCompletionOptionId('people', 'with space')).not.toBe(
      getCompletionOptionId('people', 'withspace'),
    );
    expect(document.getElementById(getCompletionOptionId('people', '1'))).toBe(textual);
    expect(textual).toHaveAttribute('aria-selected', 'true');
    rerender(
      <Harness items={[requireDefined(items[1]), requireDefined(items[0])]} activeKey={1} />,
    );
    expect(screen.getAllByRole('option')).toEqual([textual, numeric]);
    expect(numeric).toHaveAttribute('aria-selected', 'true');
  });

  it('UIC-COMPLETION-LIST-1.1 UIC-COMPLETION-LIST-1.2 shows the options in a non-modal popover', async () => {
    render(<Harness />);
    await screen.findByRole('listbox');
    const popover = document.querySelector<HTMLElement>('.ui-completion-list');
    expect(popover).not.toHaveAttribute('role', 'dialog');
    expect(popover?.style.zIndex).toBe('130');
    const list = screen.getByRole('listbox', { name: 'Suggestions' });
    expect(list).toHaveAttribute('id', 'people');
    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Maria Santos Design',
      'Jon Berg',
      'Team A',
    ]);
    expect(options[0]).toHaveAccessibleName('Maria Santos Design');
    expect(options[0]).toHaveAttribute('id', getCompletionOptionId('people', 'maria'));
    expect(options[2]).toHaveAttribute('id', getCompletionOptionId('people', 'team a'));
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[0]).toHaveAttribute('data-focused', 'true');
    expect(options[0]).toHaveAttribute('data-kind', 'person');
    expect(options[1]).toHaveAttribute('aria-selected', 'false');
    expect(options[1]).not.toHaveAttribute('data-kind');
    expectHooksMatchSpec(document.body, 'COMPLETION-LIST', {
      slots: ['listbox', 'option', 'label', 'description'],
    });
  });

  it('UIC-COMPLETION-LIST-1.6 shows neighbouring items of a group under its heading', async () => {
    const items: CompletionListItem[] = [
      { id: 'paragraph', label: 'Paragraph', group: 'Text' },
      { id: 'heading', label: 'Heading', group: 'Text' },
      { id: 'bullets', label: 'Bulleted list', group: 'Lists' },
      { id: 'plain', label: 'Plain' },
    ];
    render(<Harness items={items} activeKey="heading" />);
    const listbox = await screen.findByRole('listbox', { name: 'Suggestions' });
    const groups = within(listbox).getAllByRole('group');
    expect(groups.map((group) => group.getAttribute('aria-labelledby'))).toHaveLength(2);
    expect(within(listbox).getByRole('group', { name: 'Text' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: 'Text' }))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Paragraph', 'Heading']);
    expect(
      within(screen.getByRole('group', { name: 'Lists' })).getAllByRole('option'),
    ).toHaveLength(1);
    // An item without a group stays in the listbox itself, and every option keeps its id.
    const plain = screen.getByRole('option', { name: 'Plain' });
    expect(plain.parentElement).toBe(listbox);
    expect(screen.getByRole('option', { name: 'Heading' })).toHaveAttribute(
      'id',
      getCompletionOptionId('people', 'heading'),
    );
    expectHooksMatchSpec(document.body, 'COMPLETION-LIST', {
      slots: ['listbox', 'group', 'group-header', 'option', 'label'],
    });
  });

  it('UIC-COMPLETION-LIST-1.1 opens against the box getTargetRect gives', async () => {
    const getTargetRect = vi.fn(() => new DOMRect(120, 40, 1, 16));
    render(<Harness getTargetRect={getTargetRect} />);
    expect(await screen.findByRole('listbox', { name: 'Suggestions' })).toBeInTheDocument();
    expect(getTargetRect).toHaveBeenCalled();
  });

  it('UIC-COMPLETION-LIST-1.2 reports only the list coming on screen and leaving it', async () => {
    const shown: boolean[] = [];
    const onShownChange = (isShown: boolean) => shown.push(isShown);
    const { rerender } = render(<Harness isOpen={false} onShownChange={onShownChange} />);
    expect(shown).toEqual([]);
    rerender(<Harness onShownChange={onShownChange} />);
    expect(await screen.findByRole('listbox', { name: 'Suggestions' })).toBeInTheDocument();
    rerender(<Harness isOpen={false} onShownChange={onShownChange} />);
    expect(shown).toEqual([true, false]);
  });

  it('UIC-COMPLETION-LIST-1.1 stays closed while closed or with nothing to show', () => {
    const { rerender } = render(<Harness isOpen={false} />);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    rerender(<Harness items={[]} />);
    expect(document.querySelector('.ui-completion-list')).toBeNull();
  });

  it('UIC-COMPLETION-LIST-1.2 draws items with renderItem and takes a caller name', async () => {
    render(
      <Harness
        aria-label="People"
        renderItem={(item, { isActive }) => `${item.label}${isActive ? ' (active)' : ''}`}
      />,
    );
    expect(await screen.findByRole('listbox', { name: 'People' })).toBeInTheDocument();
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Maria Santos (active)',
      'Jon Berg',
      'Team A',
    ]);
  });

  it('UIC-COMPLETION-LIST-1.3 activates under the pointer and acts on press without taking focus', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<Harness onAction={onAction} />);
    const input = screen.getByRole('textbox');
    input.focus();
    const jon = await screen.findByRole('option', { name: 'Jon Berg' });
    await user.hover(jon);
    expect(jon).toHaveAttribute('aria-selected', 'true');
    await user.click(jon);
    expect(onAction).toHaveBeenCalledWith('jon');
    expect(input).toHaveFocus();
  });

  it('UIC-COMPLETION-LIST-1.3 keeps the active option on layout entry until the mouse moves', async () => {
    const user = userEvent.setup();
    const onActiveKeyChange = vi.fn();
    render(<Harness onActiveKeyChange={onActiveKeyChange} />);
    const jon = await screen.findByRole('option', { name: 'Jon Berg' });
    if ('PointerEvent' in globalThis) {
      // eslint-disable-next-line testing-library/prefer-user-event -- Layout emits entry beneath a stationary mouse without the move that user.hover includes.
      fireEvent.pointerOver(jon, { pointerType: 'mouse' });
    } else {
      // eslint-disable-next-line testing-library/prefer-user-event -- Simulate the same layout-only entry in the mouse fallback.
      fireEvent.mouseOver(jon);
    }
    expect(onActiveKeyChange).not.toHaveBeenCalled();
    expect(screen.getByRole('option', { name: 'Maria Santos Design' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.hover(jon);
    expect(onActiveKeyChange).toHaveBeenCalledExactlyOnceWith('jon');
  });

  it('UIC-COMPLETION-LIST-1.3 acts only on a press released over the option, and a touch does not hover', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<Harness onAction={onAction} />);
    const input = screen.getByRole('textbox');
    input.focus();
    const jon = await screen.findByRole('option', { name: 'Jon Berg' });
    await user.pointer([
      { keys: '[MouseLeft>]', target: jon },
      { target: document.body },
      { keys: '[/MouseLeft]' },
    ]);
    expect(onAction).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
    const team = screen.getByRole('option', { name: 'Team A' });
    await user.pointer({ keys: '[TouchA]', target: team });
    expect(onAction).toHaveBeenCalledWith('team a');
    expect(team).toHaveAttribute('aria-selected', 'false');
    expect(input).toHaveFocus();
  });

  it('UIC-COMPLETION-LIST-1.4 shows the active documentation, an empty state and a footer', async () => {
    const { rerender } = render(<Harness activeKey="jon" footer="3 matches" />);
    const jon = await screen.findByRole('option', { name: 'Jon Berg' });
    const documentation = document.querySelector('.ui-completion-list__documentation');
    expect(documentation).toHaveTextContent('Field research, Oslo office.');
    expect(jon).toHaveAccessibleDescription('Field research, Oslo office.');
    expect(document.querySelector('.ui-completion-list__footer')).toHaveTextContent('3 matches');
    expectHooksMatchSpec(document.body, 'COMPLETION-LIST', { slots: ['documentation', 'footer'] });
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    rerender(<Harness items={[]} emptyState={'No people found'} />);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(status).toHaveTextContent('No people found');
    expect(status.firstElementChild).toHaveAttribute('id', 'people');
    expectHooksMatchSpec(document.body, 'COMPLETION-LIST', { slots: ['empty'] });
  });

  it('UIC-COMPLETION-LIST-1.5 puts the class and data attributes on the popover and the id on the list', async () => {
    render(<Harness className="caller" data-testid="probe" />);
    await screen.findByRole('listbox');
    const popover = document.querySelector('.ui-completion-list');
    expect(popover).toHaveClass('caller');
    expect(popover).toHaveAttribute('data-testid', 'probe');
    expect(popover).not.toHaveAttribute('id', 'people');
    expect(screen.getByRole('listbox')).toHaveAttribute('id', 'people');
    expectHooksMatchSpec(document.body, 'COMPLETION-LIST', { callerAttributes: ['data-testid'] });
  });

  it('UIC-COMPLETION-LIST-1.1 stays open while a mirror layer scrolls and closes when the editor scrolls', async () => {
    const onOpenChange = vi.fn();
    render(<MirrorHarness onOpenChange={onOpenChange} />);
    await screen.findByRole('listbox');
    screen.getByRole('textbox', { name: 'Source' }).focus();
    fireEvent.scroll(screen.getByRole('region', { name: 'Mirror' }));
    expect(onOpenChange).not.toHaveBeenCalled();
    // The hold ends with the mirror's scroll.
    await new Promise((resolve) => {
      setTimeout(resolve);
    });
    fireEvent.scroll(screen.getByRole('region', { name: 'Editor' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  describe('with many matches', () => {
    const many: CompletionListItem[] = Array.from({ length: 1000 }, (_, index) => ({
      id: index,
      label: `item${index}`,
    }));

    it('UIC-COMPLETION-LIST-1.7 draws the options near the view and the active one', async () => {
      const { observed, reportInView } = recordIntersections();
      const { rerender } = render(<Harness items={many} activeKey={0} />);
      const first = await screen.findByRole('option', { name: 'item0' });
      expect(first).toHaveAttribute('aria-setsize', '1000');
      expect(first).toHaveAttribute('aria-posinset', '1');
      expect(screen.getAllByRole('option')).toHaveLength(50);
      expect(windows()).toHaveLength(19);
      expect(windows()[0]).toHaveTextContent('item50 item51');
      expectHooksMatchSpec(document.body, 'COMPLETION-LIST', { slots: ['window'] });

      // Up from the first option wraps to the last, which draws in the same render.
      rerender(<Harness items={many} activeKey={999} />);
      const last = document.getElementById(getCompletionOptionId('people', 999));
      expect(last).toHaveAttribute('aria-selected', 'true');
      expect(last).toHaveAttribute('aria-posinset', '1000');
      expect(screen.getAllByRole('option')).toHaveLength(100);

      const second = requireDefined(windows()[0]);
      expect(observed).toContain(second);
      act(() => reportInView(second));
      expect(screen.getByRole('option', { name: 'item50' })).toBeInTheDocument();
    });

    it('UIC-COMPLETION-LIST-1.7 keeps the headings of groups away from the view', async () => {
      recordIntersections();
      const grouped = many.map((item, index) => ({ ...item, group: index < 120 ? 'Near' : 'Far' }));
      render(<Harness items={grouped} activeKey={0} />);
      const near = await screen.findByRole('group', { name: 'Near' });
      expect(within(near).getAllByRole('option')).toHaveLength(50);
      const far = screen.getByRole('group', { name: 'Far' });
      expect(within(far).queryByRole('option')).not.toBeInTheDocument();
      // The chunk of 100 to 149 stands in once in each group.
      expect(within(near).getByText(/item119$/)).toHaveTextContent(/^item100 /);
      expect(within(far).getByText(/item149$/)).toHaveTextContent(/^item120 /);
    });

    it('UIC-COMPLETION-LIST-1.7 draws two options when the active one moves', async () => {
      const drawn: string[] = [];
      const renderItem = (item: CompletionListItem) => {
        drawn.push(item.label);
        return item.label;
      };
      const items = many.slice(0, 80);
      const { rerender } = render(
        <Harness items={items} activeKey={0} renderItem={renderItem} onAction={() => undefined} />,
      );
      await screen.findByRole('option', { name: 'item0' });
      expect(document.querySelector('[aria-setsize]')).toBeNull();
      drawn.length = 0;
      rerender(
        <Harness items={items} activeKey={1} renderItem={renderItem} onAction={() => undefined} />,
      );
      expect(drawn).toEqual(['item0', 'item1']);
    });
  });
});
