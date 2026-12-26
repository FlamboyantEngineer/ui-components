import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { keysOf } from '../../../test/selection.js';
import type { Key, Selection } from '../../core/props.js';
import { I18nProvider } from '../../primitives/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Outline } from '../outline/outline.js';
import { HeadingLevelContext } from '../section-header/section-header.js';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Disclosure,
  DisclosureHeader,
  DisclosurePanel,
  DisclosureTitle,
} from './disclosure.js';

const glyphOf = (trigger: HTMLElement) =>
  trigger.querySelector('.ui-disclosure__indicator')?.getAttribute('data-glyph');

const fruits = ['Apples', 'Pears', 'Plums'] as const;

function FruitGroup(props: Omit<Parameters<typeof Accordion>[0], 'children'>) {
  return (
    <Accordion {...props}>
      {fruits.map((fruit) => (
        <Disclosure key={fruit} id={fruit.toLowerCase()} title={fruit}>
          <p>{fruit} in rows</p>
        </Disclosure>
      ))}
    </Accordion>
  );
}

const drawExpanded = (isExpanded: boolean) => (
  <Disclosure title="Shipping" isExpanded={isExpanded}>
    <p>Ships in two days</p>
  </Disclosure>
);

const drawActivity = (mode: 'visible' | 'hidden') => (
  <Activity mode={mode}>
    <Disclosure title="Shipping" defaultExpanded>
      <p>Ships in two days</p>
    </Disclosure>
  </Activity>
);

describe('Disclosure', () => {
  it('UIC-DISCLOSURE-1.2 shows a panel that opens again before its closing has ended', async () => {
    const { container, rerender } = render(drawExpanded(true));
    const panel = container.querySelector('.ui-disclosure__panel');
    rerender(drawExpanded(false));
    rerender(drawExpanded(true));
    // The end of the closing comes in a microtask, after the panel has opened again.
    await act(() => Promise.resolve());
    await waitFor(() => expect(panel).not.toHaveAttribute('hidden'));
    expect(screen.getByRole('button', { name: 'Shipping' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('UIC-DISCLOSURE-1.2 settles a panel an Activity hid while it slid', async () => {
    const { container, rerender } = render(drawActivity('visible'));
    const panel = htmlElement(container.querySelector('.ui-disclosure__panel'));
    rerender(drawActivity('hidden'));
    // What the dropped end of the slide leaves: the height it was measured at.
    panel.style.setProperty('--disclosure-panel-height', '92px');
    rerender(drawActivity('visible'));
    await waitFor(() =>
      expect(panel.style.getPropertyValue('--disclosure-panel-height')).toBe('auto'),
    );
  });

  it('UIC-DISCLOSURE-1.1 UIC-DISCLOSURE-4.1 draws a titled trigger in a heading and its panel', () => {
    const { container } = render(
      <Disclosure title="Shipping">
        <p>Ships in two days</p>
      </Disclosure>,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root).toHaveClass('ui-disclosure');
    const heading = screen.getByRole('heading', { level: 3, name: 'Shipping' });
    expect(heading).toHaveClass('ui-disclosure__heading');
    const trigger = within(heading).getByRole('button', { name: 'Shipping' });
    expect(trigger).toHaveClass('ui-disclosure__trigger');
    expect(trigger.querySelector('.ui-disclosure__title')).toHaveTextContent('Shipping');
    expect(trigger.querySelector('.ui-disclosure__indicator')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    const panel = htmlElement(container.querySelector('.ui-disclosure__panel'));
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveAttribute('role', 'group');
    expect(panel).toHaveAttribute('aria-labelledby', trigger.id);
    expect(panel).toHaveAttribute('aria-hidden', 'true');
    expect(panel).toHaveTextContent('Ships in two days');
    expectHooksMatchSpec(container, 'DISCLOSURE', {
      slots: ['heading', 'trigger', 'indicator', 'title', 'panel'],
    });
  });

  it('UIC-DISCLOSURE-1.2 toggles its panel and keeps it mounted while collapsed', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Disclosure title="Shipping">
        <input aria-label="Note" defaultValue="Leave at the door" />
      </Disclosure>,
    );
    const root = htmlElement(container.firstElementChild);
    const trigger = screen.getByRole('button', { name: 'Shipping' });
    const panel = htmlElement(container.querySelector('.ui-disclosure__panel'));
    expect(panel).toHaveAttribute('hidden', 'until-found');
    expect(panel.style.getPropertyValue('--disclosure-panel-height')).toBe('0px');
    await user.click(trigger);
    expect(root).toHaveAttribute('data-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(panel).not.toHaveAttribute('hidden');
    expect(panel).not.toHaveAttribute('aria-hidden', 'true');
    await user.clear(screen.getByRole('textbox', { name: 'Note' }));
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'Ring twice');
    await user.click(trigger);
    expect(root).not.toHaveAttribute('data-expanded');
    expect(panel).toHaveAttribute('hidden', 'until-found');
    await user.click(trigger);
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('Ring twice');
    expectHooksMatchSpec(container, 'DISCLOSURE', { slots: ['panel'] });
  });

  it('UIC-DISCLOSURE-1.3 starts expanded or follows a controlled state', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const { rerender } = render(
      <Disclosure title="Returns" defaultExpanded onExpandedChange={onExpandedChange}>
        Within thirty days
      </Disclosure>,
    );
    const trigger = screen.getByRole('button', { name: 'Returns' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await user.click(trigger);
    expect(onExpandedChange).toHaveBeenLastCalledWith(false);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    rerender(
      <Disclosure title="Returns" isExpanded onExpandedChange={onExpandedChange}>
        Within thirty days
      </Disclosure>,
    );
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await user.click(trigger);
    expect(onExpandedChange).toHaveBeenLastCalledWith(false);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-DISCLOSURE-1.4 places the indicator at either end and turns it with the state', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(<Disclosure title="Sizes">S, M and L</Disclosure>);
    const root = htmlElement(container.firstElementChild);
    const trigger = screen.getByRole('button', { name: 'Sizes' });
    expect(root).toHaveAttribute('data-indicator-position', 'start');
    expect(trigger).toHaveAttribute('data-indicator-position', 'start');
    expect(trigger.firstElementChild).toHaveClass('ui-disclosure__indicator');
    expect(glyphOf(trigger)).toBe('chevron-right');
    await user.click(trigger);
    expect(glyphOf(trigger)).toBe('chevron-down');

    rerender(
      <Disclosure title="Sizes" indicatorPosition="end">
        S, M and L
      </Disclosure>,
    );
    expect(root).toHaveAttribute('data-indicator-position', 'end');
    expect(trigger).toHaveAttribute('data-indicator-position', 'end');
    expect(trigger.lastElementChild).toHaveClass('ui-disclosure__indicator');
    expect(glyphOf(trigger)).toBe('chevron-up');
    await user.click(trigger);
    expect(glyphOf(trigger)).toBe('chevron-down');
    expectHooksMatchSpec(container, 'DISCLOSURE');

    rerender(
      <I18nProvider locale="ar-EG">
        <Disclosure title="Sizes">S, M and L</Disclosure>
      </I18nProvider>,
    );
    expect(glyphOf(screen.getByRole('button', { name: 'Sizes' }))).toBe('chevron-left');
  });

  it('UIC-DISCLOSURE-1.5 takes the automatic heading level and hands the next one to its panel', () => {
    render(
      <HeadingLevelContext value={1}>
        <Disclosure title="Garden" defaultExpanded>
          <Disclosure title="Orchard" defaultExpanded>
            <Disclosure title="Apples">Twelve trees</Disclosure>
          </Disclosure>
        </Disclosure>
        <Disclosure title="Shed" headingLevel={5}>
          <Disclosure title="Tools">Rake</Disclosure>
        </Disclosure>
      </HeadingLevelContext>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Garden' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Orchard' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Apples' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 5, name: 'Shed' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 6, name: 'Tools', hidden: true }),
    ).toBeInTheDocument();
  });

  it('UIC-DISCLOSURE-1.6 refuses presses and focus while disabled', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const { container } = render(
      <Disclosure title="Gift wrap" isDisabled defaultExpanded onExpandedChange={onExpandedChange}>
        Paper and ribbon
      </Disclosure>,
    );
    const root = htmlElement(container.firstElementChild);
    const trigger = screen.getByRole('button', { name: 'Gift wrap' });
    expect(root).toHaveAttribute('data-disabled', 'true');
    expect(trigger).toHaveAttribute('data-disabled', 'true');
    expect(trigger).toBeDisabled();
    await user.click(trigger);
    await user.tab();
    expect(trigger).not.toHaveFocus();
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expectHooksMatchSpec(container, 'DISCLOSURE');
  });

  it('UIC-DISCLOSURE-1.7 appends the caller class and forwards data attributes, ref and render', () => {
    const ref = { current: null as HTMLDivElement | null };
    const { container } = render(
      <Disclosure
        title="Notes"
        className="caller"
        data-owner="notes"
        data-indicator-position="caller"
        ref={ref}
        defaultExpanded
        render={(props, state) => <section {...props} aria-busy={!state.isExpanded} />}
      >
        Plain text
      </Disclosure>,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root.tagName).toBe('SECTION');
    expect(root).toHaveAttribute('data-owner', 'notes');
    expect(root).toHaveAttribute('aria-busy', 'false');
    expect(root).toHaveClass('ui-disclosure', 'caller');
    expect(root).toHaveAttribute('data-indicator-position', 'start');
    expect(ref.current).toBe(root);
    expectHooksMatchSpec(document.body, 'DISCLOSURE', { callerAttributes: ['data-owner'] });
  });

  it('UIC-DISCLOSURE-1.7 forwards caller attributes on the composed parts', () => {
    render(
      <Disclosure defaultExpanded>
        <DisclosureHeader className="row" id="header" data-part="header">
          <DisclosureTitle className="title" id="title" data-part="title">
            Notes
          </DisclosureTitle>
        </DisclosureHeader>
        <DisclosurePanel className="body" id="body" data-part="panel">
          Plain text
        </DisclosurePanel>
      </Disclosure>,
    );
    const header = document.getElementById('header');
    expect(header).toHaveClass('ui-disclosure__header', 'row');
    expect(header).toHaveAttribute('data-part', 'header');
    const heading = screen.getByRole('heading', { name: 'Notes' });
    expect(heading).toHaveClass('ui-disclosure__heading', 'title');
    expect(heading).toHaveAttribute('id', 'title');
    expect(heading).toHaveAttribute('data-part', 'title');
    const panel = document.getElementById('body');
    expect(panel).toHaveClass('ui-disclosure__panel', 'body');
    expect(panel).toHaveAttribute('data-part', 'panel');
    expect(screen.getByRole('button', { name: 'Notes' })).toHaveAttribute('aria-controls', 'body');
    expectHooksMatchSpec(document.body, 'DISCLOSURE', { callerAttributes: ['data-part'] });
  });
});

describe('Composed disclosures', () => {
  it('UIC-DISCLOSURE-2.1 hands its trigger button to triggerRef', () => {
    const triggerRef = { current: null as HTMLButtonElement | null };
    render(
      <Disclosure>
        <DisclosureTitle triggerRef={triggerRef}>Harvest</DisclosureTitle>
        <DisclosurePanel>Apples</DisclosurePanel>
      </Disclosure>,
    );
    expect(triggerRef.current).toBe(screen.getByRole('button', { name: 'Harvest' }));
  });

  it('UIC-DISCLOSURE-2.1 UIC-DISCLOSURE-2.2 keeps header actions outside the trigger', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onExpandedChange = vi.fn();
    const { container } = render(
      <Disclosure indicatorPosition="end" headingLevel={4} onExpandedChange={onExpandedChange}>
        <DisclosureHeader>
          <DisclosureTitle>Delivery address</DisclosureTitle>
          <button type="button" onClick={onEdit}>
            Edit
          </button>
        </DisclosureHeader>
        <DisclosurePanel
          role="region"
          render={(props, state) => (
            <div {...props} aria-busy={state.isFocusVisibleWithin ? undefined : false} />
          )}
        >
          12 Harbour Road
        </DisclosurePanel>
      </Disclosure>,
    );
    const header = htmlElement(container.querySelector('.ui-disclosure__header'));
    const heading = within(header).getByRole('heading', { level: 4, name: 'Delivery address' });
    const trigger = within(heading).getByRole('button', { name: 'Delivery address' });
    expect(trigger).toHaveAttribute('data-indicator-position', 'end');
    await user.click(within(header).getByRole('button', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onExpandedChange).not.toHaveBeenCalled();
    await user.click(trigger);
    expect(onExpandedChange).toHaveBeenCalledWith(true);
    const region = screen.getByRole('region', { name: 'Delivery address' });
    expect(region).toHaveTextContent('12 Harbour Road');
    expect(region).toHaveAttribute('aria-busy', 'false');
    expectHooksMatchSpec(container, 'DISCLOSURE', { slots: ['header', 'heading', 'panel'] });
  });
});

const button = (name: string) => screen.getByRole('button', { name });

function Controlled() {
  const [keys, setKeys] = useState<Set<Key>>(new Set(['apples', 'plums']));
  return (
    <>
      <FruitGroup allowsMultipleExpanded expandedKeys={keys} onExpandedChange={setKeys} />
      <output>{[...keys].join(' ')}</output>
      <button type="button" onClick={() => setKeys(new Set())}>
        Collapse all
      </button>
    </>
  );
}

describe('Accordion', () => {
  it('UIC-DISCLOSURE-3.1 opens one disclosure at a time unless multiple are allowed', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(<FruitGroup />);
    expect(container.firstElementChild).toHaveClass('ui-disclosure-group');
    await user.click(button('Apples'));
    await user.click(button('Pears'));
    expect(button('Apples')).toHaveAttribute('aria-expanded', 'false');
    expect(button('Pears')).toHaveAttribute('aria-expanded', 'true');
    expectHooksMatchSpec(container, 'DISCLOSURE');

    rerender(<FruitGroup allowsMultipleExpanded />);
    await user.click(button('Plums'));
    expect(button('Pears')).toHaveAttribute('aria-expanded', 'true');
    expect(button('Plums')).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-DISCLOSURE-3.2 follows default and controlled expanded keys', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn<(keys: Selection) => void>();
    const { unmount } = render(
      <FruitGroup defaultExpandedKeys={['pears']} onExpandedChange={onExpandedChange} />,
    );
    expect(screen.getByRole('button', { name: 'Pears' })).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'Plums' }));
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['plums']));
    unmount();
    render(<Controlled />);
    expect(screen.getByRole('button', { name: 'Plums' })).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'Pears' }));
    expect(screen.getByRole('status')).toHaveTextContent('apples plums pears');
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));
    for (const fruit of fruits) {
      expect(screen.getByRole('button', { name: fruit })).toHaveAttribute('aria-expanded', 'false');
    }
  });

  it('UIC-DISCLOSURE-3.2 addresses disclosures whose id is 0 or empty', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn<(keys: Selection) => void>();
    render(
      <Accordion
        allowsMultipleExpanded
        defaultExpandedKeys={[0]}
        onExpandedChange={onExpandedChange}
      >
        <Disclosure id={0} title="Zero">
          First
        </Disclosure>
        <Disclosure id="" title="Blank">
          Second
        </Disclosure>
        <Disclosure id="0" title="Text zero">
          Third
        </Disclosure>
      </Accordion>,
    );
    expect(screen.getByRole('button', { name: 'Zero' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Text zero' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.click(screen.getByRole('button', { name: 'Blank' }));
    expect(keysOf(requireDefined(onExpandedChange.mock.lastCall)[0])).toEqual([0, '']);
    await user.click(screen.getByRole('button', { name: 'Zero' }));
    expect(keysOf(requireDefined(onExpandedChange.mock.lastCall)[0])).toEqual(['']);
  });

  it('UIC-DISCLOSURE-3.2 lets the group keys win over a disclosure state', () => {
    render(
      <Accordion defaultExpandedKeys={['figs']}>
        <Disclosure id="figs" title="Figs" defaultExpanded={false}>
          Purple
        </Disclosure>
        <Disclosure id="dates" title="Dates" defaultExpanded>
          Brown
        </Disclosure>
      </Accordion>,
    );
    expect(screen.getByRole('button', { name: 'Figs' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Dates' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-DISCLOSURE-3.2 opens only the first of several keys one at a time, and reports nothing for it', () => {
    const onExpandedChange = vi.fn<(keys: Selection) => void>();
    const keys = ['pears', 'plums'];
    const { rerender } = render(
      <FruitGroup expandedKeys={keys} onExpandedChange={onExpandedChange} />,
    );
    expect(screen.getByRole('button', { name: 'Pears' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Plums' })).toHaveAttribute('aria-expanded', 'false');
    rerender(<FruitGroup expandedKeys={keys} onExpandedChange={onExpandedChange} />);
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('UIC-DISCLOSURE-3.2 opens only the first default key one at a time, without a report', () => {
    const onExpandedChange = vi.fn<(keys: Selection) => void>();
    render(
      <FruitGroup defaultExpandedKeys={['plums', 'apples']} onExpandedChange={onExpandedChange} />,
    );
    expect(screen.getByRole('button', { name: 'Plums' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Apples' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('UIC-DISCLOSURE-3.2 warns in development of a disclosure without id in an accordion', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <Accordion>
        <Disclosure title="Notes">Body</Disclosure>
        <Disclosure id="kept" title="Kept">
          <Disclosure title="Inner">Nested in a panel, so not a group member</Disclosure>
        </Disclosure>
      </Accordion>,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.lastCall?.[0]).toMatch(/needs an `id`/);
  });

  it('UIC-DISCLOSURE-3.3 UIC-DISCLOSURE-1.7 disables every disclosure of a disabled group', () => {
    const ref = { current: null as HTMLDivElement | null };
    const { container } = render(
      <FruitGroup
        isDisabled
        className="caller"
        ref={ref}
        id="fruits"
        data-owner="garden"
        render={(props, state) => <section {...props} aria-disabled={state.isDisabled} />}
      />,
    );
    const group = htmlElement(container.firstElementChild);
    expect(group.tagName).toBe('SECTION');
    expect(group).toHaveAttribute('aria-disabled', 'true');
    expect(ref.current).toBe(group);
    expect(group).toHaveClass('ui-disclosure-group', 'caller');
    expect(group).toHaveAttribute('id', 'fruits');
    expect(group).toHaveAttribute('data-owner', 'garden');
    expect(group).toHaveAttribute('data-disabled', 'true');
    for (const fruit of fruits) {
      expect(screen.getByRole('button', { name: fruit })).toBeDisabled();
    }
    expect(container.querySelectorAll('.ui-disclosure[data-disabled]')).toHaveLength(3);
    expectHooksMatchSpec(container, 'DISCLOSURE', { callerAttributes: ['data-owner'] });
  });
});

describe('Disclosure accessibility', () => {
  it('UIC-DISCLOSURE-4.2 toggles with Enter and Space and tabs between triggers', async () => {
    const user = userEvent.setup();
    render(<FruitGroup allowsMultipleExpanded />);
    await user.tab();
    const apples = screen.getByRole('button', { name: 'Apples' });
    expect(apples).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(apples).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard(' ');
    expect(apples).toHaveAttribute('aria-expanded', 'false');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Pears' })).toHaveFocus();
  });

  it('UIC-DISCLOSURE-4.2 moves between the triggers of a group with arrows, Home and End', async () => {
    const user = userEvent.setup();
    render(
      <Accordion defaultExpandedKeys={['three']}>
        <Disclosure id="one" title="One" />
        <Disclosure id="two" title="Two" isDisabled />
        <Disclosure id="three" title="Three">
          <Accordion>
            <Disclosure id="inner" title="Inner" />
          </Accordion>
        </Disclosure>
        <Disclosure id="four" title="Four" />
      </Accordion>,
    );
    button('One').focus();
    await user.keyboard('{ArrowDown}');
    expect(button('Three')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(button('Four')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(button('One')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(button('Four')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(button('One')).toHaveFocus();
    await user.keyboard('{End}');
    expect(button('Four')).toHaveFocus();
    // Chords are the browser's and the system's.
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}{Control>}{Home}{/Control}');
    expect(button('Four')).toHaveFocus();
    button('Inner').focus();
    await user.keyboard('{ArrowDown}');
    expect(button('Inner')).toHaveFocus();
  });

  it('UIC-DISCLOSURE-4.2 ignores arrow keys outside a group and lets other keys through', async () => {
    const user = userEvent.setup();
    const onKeyDown = vi.fn<(key: string) => void>();
    render(
      <div onKeyDown={(event) => onKeyDown(event.key)}>
        <Disclosure title="Alone" />
        <Disclosure title="Beside" />
        <FruitGroup />
      </div>,
    );
    screen.getByRole('button', { name: 'Alone' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('button', { name: 'Alone' })).toHaveFocus();
    screen.getByRole('button', { name: 'Pears' }).focus();
    await user.keyboard('{Escape}{ArrowDown}');
    expect(screen.getByRole('button', { name: 'Plums' })).toHaveFocus();
    expect(onKeyDown.mock.calls).toEqual([['ArrowDown'], ['Escape']]);
  });

  it('UIC-DISCLOSURE-4.3 expands when find in page matches its collapsed panel', () => {
    const onExpandedChange = vi.fn();
    const { container } = render(
      <FruitGroup allowsMultipleExpanded onExpandedChange={onExpandedChange} />,
    );
    const panels = container.querySelectorAll<HTMLElement>('.ui-disclosure__panel');
    fireEvent(htmlElement(panels[1]), new Event('beforematch'));
    expect(onExpandedChange).toHaveBeenCalledWith(new Set(['pears']));
    expect(screen.getByRole('button', { name: 'Pears' })).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('Disclosure content scope', () => {
  it("UIC-DISCLOSURE-3.1 keeps a disclosure in a grouped disclosure's panel out of the group", async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    render(
      <Accordion defaultExpandedKeys={['section']} onExpandedChange={onExpandedChange}>
        <Disclosure id="section" title="Section">
          <Disclosure title="Advanced" defaultExpanded>
            <p>Advanced options</p>
          </Disclosure>
        </Disclosure>
        <Disclosure id="other" title="Other">
          <p>Other options</p>
        </Disclosure>
      </Accordion>,
    );
    const advanced = screen.getByRole('button', { name: 'Advanced' });
    expect(advanced).toHaveAttribute('aria-expanded', 'true');
    await user.click(advanced);
    expect(advanced).toHaveAttribute('aria-expanded', 'false');
    await user.click(advanced);
    expect(advanced).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Section' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it("UIC-DISCLOSURE-3.1 UIC-EXPAND-TOGGLE-1.7 lets an outline in a disclosure's panel own its toggles", async () => {
    const user = userEvent.setup();
    render(
      <Disclosure title="Contents" defaultExpanded>
        <Outline
          headings={[
            { id: 'intro', label: 'Introduction', level: 1 },
            { id: 'scope', label: 'Scope', level: 2 },
          ]}
        />
      </Disclosure>,
    );
    const toggle = screen.getByRole('button', { name: 'Sections in Introduction' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Contents' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });
});

it('UIC-DISCLOSURE-5.1 composes a headingless collapsible with a stable panel and trigger ref', async () => {
  const user = userEvent.setup();
  const triggerRef = { current: null as HTMLButtonElement | null };
  const onPress = vi.fn();
  render(
    <HeadingLevelContext value={3}>
      <Collapsible>
        <CollapsibleTrigger ref={triggerRef} className="caller" onPress={onPress}>
          Show shipping terms
        </CollapsibleTrigger>
        <CollapsibleContent role="region">
          <Disclosure title="Domestic shipping">Ships in two days.</Disclosure>
        </CollapsibleContent>
      </Collapsible>
    </HeadingLevelContext>,
  );
  const trigger = screen.getByRole('button', { name: 'Show shipping terms' });
  expect(trigger).toBe(triggerRef.current);
  expect(trigger).toHaveClass('caller', 'ui-disclosure__trigger');
  expect(screen.queryByRole('heading', { name: 'Show shipping terms' })).not.toBeInTheDocument();
  await user.click(trigger);
  expect(onPress).toHaveBeenCalledTimes(1);
  const panel = screen.getByRole('region', { name: 'Show shipping terms' });
  expect(trigger).toHaveAttribute('aria-controls', panel.id);
  expect(within(panel).getByRole('heading', { name: 'Domestic shipping', level: 4 })).toBeVisible();
});

it('UIC-DISCLOSURE-5.1 composes accordion headings with contextual actions and shared expansion', async () => {
  const user = userEvent.setup();
  const onEdit = vi.fn();
  render(
    <Accordion defaultExpandedKeys={[0]}>
      <AccordionItem id={0}>
        <DisclosureHeader>
          <AccordionTrigger>First shipment</AccordionTrigger>
          <button type="button" onClick={onEdit}>
            Edit shipment
          </button>
        </DisclosureHeader>
        <AccordionContent>Ships on Tuesday.</AccordionContent>
      </AccordionItem>
      <AccordionItem id="">
        <AccordionTrigger>Second shipment</AccordionTrigger>
        <AccordionContent>Ships on Thursday.</AccordionContent>
      </AccordionItem>
    </Accordion>,
  );
  const heading = screen.getByRole('heading', { name: 'First shipment', level: 3 });
  const first = within(heading).getByRole('button', { name: 'First shipment' });
  const second = screen.getByRole('button', { name: 'Second shipment' });
  expect(first).toHaveAttribute('aria-expanded', 'true');
  expect(first).toHaveAttribute('data-indicator-position', 'end');
  await user.click(screen.getByRole('button', { name: 'Edit shipment' }));
  expect(onEdit).toHaveBeenCalledTimes(1);
  expect(first).toHaveAttribute('aria-expanded', 'true');
  await user.click(first);
  await user.keyboard('{ArrowDown}');
  expect(second).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(second).toHaveAttribute('aria-expanded', 'true');
  expect(first).toHaveAttribute('aria-expanded', 'false');
});
