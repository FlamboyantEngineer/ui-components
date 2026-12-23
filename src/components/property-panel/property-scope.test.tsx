import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UiProvider } from '../../core/provider.js';
import { Input } from '../../primitives/index.js';
import { Button } from '../button/button.js';
import { Field, useFieldState } from '../field/field.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import {
  PropertyCard,
  PropertyGroup,
  PropertyPanel,
  PropertyRow,
  PropertySection,
} from '../property-panel/property-panel.js';
import { TextMatch } from '../text-match/text-match.js';
import { PropertyScope } from './property-scope.js';

function Draft({ label }: { label: string }) {
  const [value, setValue] = useState('');
  return (
    <input aria-label={label} value={value} onChange={(event) => setValue(event.target.value)} />
  );
}

function NameField() {
  const state = useFieldState<string>({ defaultValue: 'Plum' });
  return (
    <Field state={state} label="Nickname">
      {(control) => (
        <Input
          {...control}
          value={state.value}
          onChange={(event) => state.setValue(event.target.value)}
        />
      )}
    </Field>
  );
}

function Settings({ query }: { query: string }) {
  return (
    <PropertyScope query={query}>
      <PropertySection title="Page setup" defaultExpanded={false}>
        <PropertyGroup title="Paper">
          <PropertyRow label="Paper size">
            <Draft label="Paper size value" />
          </PropertyRow>
          <PropertyRow label="Orientation">portrait</PropertyRow>
        </PropertyGroup>
        <PropertyGroup title="Edges">
          <PropertyRow label="Margins" keywords={['Top', 'Bottom']}>
            10
          </PropertyRow>
        </PropertyGroup>
      </PropertySection>
      <PropertySection title="Text styles">
        <PropertyCard title="Line-height">
          <PropertyRow label="Value">1.5</PropertyRow>
        </PropertyCard>
        <PropertyCard title="Body">
          <PropertyRow label="Font family">Serif</PropertyRow>
        </PropertyCard>
      </PropertySection>
    </PropertyScope>
  );
}

/** The part whose text slot reads `text`, even while marks split it. */
function part(hook: string, slot: string, text: string) {
  const parts = Array.from(document.querySelectorAll<HTMLElement>(`.${hook}`));
  return htmlElement(
    parts.find((element) => element.querySelector(`.${hook}__${slot}`)?.textContent === text),
  );
}

function row(label: string) {
  return part('ui-property-row', 'label', label);
}

function section(title: string) {
  return part('ui-property-section', 'title', title);
}

/** The row whose label reads `label`, whatever marks split its text. */
function rowByLabel(label: string) {
  return [...document.querySelectorAll('.ui-property-row')].find(
    (row) => row.querySelector('.ui-property-row__label')?.textContent === label,
  );
}

const startsWith = (text: string, query: string) =>
  text
    .toLowerCase()
    .split(' ')
    .some((word) => word.startsWith(query.trim().toLowerCase()));

function Inspector({ query }: { query: string }) {
  return (
    <UiProvider locale="en-US">
      <PropertyScope query={query}>
        <PropertyPanel aria-label="Inspector">
          <PropertySection title="Dimensions">
            <PropertyGroup title="Measures">
              <PropertyRow label="Width">
                <Draft label="Width value" />
              </PropertyRow>
              <PropertyRow label="Depth">3</PropertyRow>
            </PropertyGroup>
            <PropertyCard title="Frame">
              <PropertyRow label="Width offset">2</PropertyRow>
            </PropertyCard>
          </PropertySection>
        </PropertyPanel>
      </PropertyScope>
    </UiProvider>
  );
}

const panel = (query: string, clear?: () => void) => (
  <PropertyScope query={query} onClear={clear}>
    <PropertyRow label="Color">red</PropertyRow>
  </PropertyScope>
);

const shadowPanel = (query: string) => (
  <PropertyPanel aria-label="Style" query={query} onQueryChange={() => undefined}>
    <PropertyRow label="Shadow">
      <PopoverTrigger defaultOpen>
        <Button>More</Button>
        <Popover aria-label="Shadow details">
          <PropertyRow label="Blur">4</PropertyRow>
          <PropertyScope query="spread">
            <PropertyRow label="Spread">2</PropertyRow>
            <PropertyRow label="Offset">1</PropertyRow>
          </PropertyScope>
        </Popover>
      </PopoverTrigger>
    </PropertyRow>
  </PropertyPanel>
);

describe('PropertyScope', () => {
  it('UIC-PROPERTY-PANEL-4.1 hides rows whose path, label and keywords miss a term, keeping them mounted', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Settings query="" />);
    await user.click(screen.getByRole('button', { name: 'Page setup 3' }));
    await user.type(screen.getByRole('textbox', { name: 'Paper size value' }), 'A4');
    for (const label of ['Paper size', 'Orientation', 'Margins', 'Value', 'Font family']) {
      expect(row(label)).not.toHaveAttribute('hidden');
    }

    rerender(<Settings query="ORIENT" />);
    expect(row('Orientation')).not.toHaveAttribute('hidden');
    expect(row('Paper size')).toHaveAttribute('hidden');
    expect(screen.getByRole('textbox', { name: 'Paper size value', hidden: true })).toHaveValue(
      'A4',
    );

    rerender(<Settings query="page bottom" />);
    expect(row('Margins')).not.toHaveAttribute('hidden');
    expect(row('Orientation')).toHaveAttribute('hidden');

    rerender(<Settings query="paper   " />);
    expect(row('Paper size')).not.toHaveAttribute('hidden');
    expect(row('Orientation')).not.toHaveAttribute('hidden');

    rerender(<Settings query="line height" />);
    expect(row('Value')).not.toHaveAttribute('hidden');

    rerender(<Settings query="   " />);
    expect(row('Font family')).not.toHaveAttribute('hidden');
    expect(screen.getByRole('textbox', { name: 'Paper size value' })).toHaveValue('A4');
  });

  it('UIC-PROPERTY-PANEL-4.2 hides empty containers, opens matching ones and restores them when the query clears', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Settings query="" />);
    const pageTrigger = htmlElement(within(section('Page setup')).getAllByRole('button')[0]);
    expect(pageTrigger).toHaveAttribute('aria-expanded', 'false');

    rerender(<Settings query="margins" />);
    expect(section('Page setup')).not.toHaveAttribute('hidden');
    expect(pageTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(part('ui-property-group', 'heading', 'Paper')).toHaveAttribute('hidden');
    expect(part('ui-property-group', 'heading', 'Edges')).not.toHaveAttribute('hidden');
    expect(section('Text styles')).toHaveAttribute('hidden');
    expect(section('Page setup').querySelector('.ui-property-section__count')).toHaveTextContent(
      '3',
    );
    await user.click(pageTrigger);
    expect(pageTrigger).toHaveAttribute('aria-expanded', 'true');

    rerender(<Settings query="body" />);
    const body = part('ui-property-card', 'title', 'Body');
    const lineHeight = part('ui-property-card', 'title', 'Line-height');
    expect(body).not.toHaveAttribute('hidden');
    expect(body).toHaveAttribute('data-expanded', 'true');
    expect(lineHeight).toHaveAttribute('hidden');
    expect(row('Font family')).not.toHaveAttribute('hidden');

    rerender(<Settings query="" />);
    expect(pageTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(body).not.toHaveAttribute('data-expanded');
    expect(section('Text styles')).not.toHaveAttribute('hidden');
  });

  it('UIC-PROPERTY-PANEL-4.2 returns a controlled section to its caller state', () => {
    const onExpandedChange = vi.fn();
    const panel = (query: string) => (
      <PropertyScope query={query}>
        <PropertySection title="Grid" isExpanded={false} onExpandedChange={onExpandedChange}>
          <PropertyRow label="Spacing">8</PropertyRow>
        </PropertySection>
      </PropertyScope>
    );
    const { rerender } = render(panel('spacing'));
    expect(screen.getByRole('button', { name: /^Grid/ })).toHaveAttribute('aria-expanded', 'true');
    rerender(panel(''));
    expect(screen.getByRole('button', { name: /^Grid/ })).toHaveAttribute('aria-expanded', 'false');
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('UIC-PROPERTY-PANEL-4.3 marks terms in titles and labels without renaming them', () => {
    render(
      <PropertyScope query="pa">
        <PropertySection title="Page setup">
          <PropertyGroup title="Paper">
            <PropertyRow label="Padding" htmlFor="padding">
              <input id="padding" />
            </PropertyRow>
          </PropertyGroup>
          <PropertyCard title="Palette">
            <PropertyRow label="Accent">x</PropertyRow>
          </PropertyCard>
          <PropertyRow label="Pet name">
            <NameField />
          </PropertyRow>
        </PropertySection>
      </PropertyScope>,
    );
    const marks = Array.from(document.querySelectorAll('mark.ui-text-match'), (mark) => [
      mark.textContent,
      mark.parentElement?.className,
    ]);
    expect(marks).toEqual([
      ['Pa', 'ui-property-section__title'],
      ['Pa', 'ui-property-group__heading'],
      ['Pa', 'ui-property-row__label'],
      ['Pa', 'ui-property-card__title'],
    ]);
    expect(screen.getByRole('textbox', { name: 'Padding' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Paper' })).toBeInTheDocument();

    const view = render(
      <PropertyScope query="nick">
        <PropertyRow label="Settings field" keywords={['Nickname']}>
          <NameField />
        </PropertyRow>
      </PropertyScope>,
    );
    const fieldLabel = htmlElement(view.container.querySelector('.ui-field__label'));
    expect(fieldLabel.querySelector('mark')).toHaveTextContent('Nick');
    expect(within(view.container).getByRole('textbox', { name: 'Nickname' })).toBeInTheDocument();
  });

  it('UIC-PROPERTY-PANEL-4.4 reports a query nothing matches and offers to clear it', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    const { container, rerender } = render(panel('', onClear));
    const status = screen.getByRole('status');
    expect(status).toHaveClass('ui-property-scope__status');
    expect(status).toBeEmptyDOMElement();

    rerender(panel(' colr ', onClear));
    expect(status).toHaveTextContent('No properties match “colr”.');
    expect(status.querySelector('.ui-empty-state')).toHaveAttribute('data-size', 'sm');
    await user.click(within(status).getByRole('button', { name: 'Clear filter' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    expectHooksMatchSpec(container, 'PROPERTY-PANEL', { slots: ['ui-property-scope__status'] });

    rerender(panel('colr'));
    expect(within(status).queryByRole('button')).not.toBeInTheDocument();

    rerender(panel('col'));
    expect(status).toBeEmptyDOMElement();
  });

  it('UIC-PROPERTY-PANEL-4.5 appends the caller class and forwards id and data attributes', () => {
    const { container } = render(
      <PropertyScope query="" className="caller" id="scope-1" data-probe="scope">
        <PropertyRow label="Color">red</PropertyRow>
      </PropertyScope>,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root.tagName).toBe('DIV');
    expect(root).toHaveClass('ui-property-scope', 'caller');
    expect(root).toHaveAttribute('id', 'scope-1');
    expect(root).toHaveAttribute('data-probe', 'scope');
    expectHooksMatchSpec(container, 'PROPERTY-PANEL', { callerAttributes: ['data-probe'] });
  });

  it('UIC-PROPERTY-PANEL-4.6 matches rows through the caller’s filter', () => {
    render(
      <PropertyScope query="ap" filter={startsWith}>
        <PropertySection title="Orchard">
          <PropertyRow label="Apple">red</PropertyRow>
          <PropertyRow label="Grape">green</PropertyRow>
          <PropertyCard title="Apricot tree">
            <PropertyRow label="Height">3 m</PropertyRow>
          </PropertyCard>
        </PropertySection>
      </PropertyScope>,
    );
    expect(rowByLabel('Apple')).not.toHaveAttribute('hidden');
    expect(rowByLabel('Grape')).toHaveAttribute('hidden');
    expect(document.querySelector('.ui-property-card')).not.toHaveAttribute('hidden');
  });

  it('UIC-PROPERTY-PANEL-4.6 calls the filter for a nonblank query that holds no terms', () => {
    const filter = vi.fn((text: string, query: string) => query === '-' && text.includes('Width'));
    function Scope({ query }: { query: string }) {
      return (
        <PropertyScope query={query} filter={filter}>
          <PropertySection title="Size">
            <PropertyGroup title="Box">
              <PropertyRow label="Width">1</PropertyRow>
              <PropertyRow label="Height">2</PropertyRow>
            </PropertyGroup>
          </PropertySection>
        </PropertyScope>
      );
    }
    const { rerender } = render(<Scope query="/" />);
    expect(filter).toHaveBeenCalledWith('Size Box Width', '/');
    expect(rowByLabel('Width')).toHaveAttribute('hidden');
    expect(rowByLabel('Height')).toHaveAttribute('hidden');
    expect(document.querySelector('.ui-property-section')).toHaveAttribute('hidden');
    expect(screen.getByRole('status')).toHaveTextContent('/');
    rerender(<Scope query="_ / " />);
    expect(screen.getByRole('status')).toHaveTextContent('_ /');
    rerender(<Scope query="-" />);
    expect(rowByLabel('Width')).not.toHaveAttribute('hidden');
    expect(rowByLabel('Height')).toHaveAttribute('hidden');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    filter.mockClear();
    rerender(<Scope query="  " />);
    expect(filter).not.toHaveBeenCalled();
    expect(rowByLabel('Height')).not.toHaveAttribute('hidden');
  });

  it('UIC-PROPERTY-PANEL-4.2 UIC-PROPERTY-PANEL-4.4 server-renders a preset query without hiding matches, then hydrates', async () => {
    const user = userEvent.setup();
    const host = document.createElement('div');
    document.body.append(host);
    host.innerHTML = renderToString(<Inspector query="Width" />);
    const section = () => host.querySelector('.ui-property-section');
    const group = () => host.querySelector('.ui-property-group');
    const status = () => host.querySelector('.ui-property-scope__status');
    expect(section()).not.toHaveAttribute('hidden');
    expect(group()).not.toHaveAttribute('hidden');
    expect(host.querySelector('.ui-property-card')).not.toHaveAttribute('hidden');
    expect(status()).toBeEmptyDOMElement();
    const recoverable: unknown[] = [];
    let app: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      app = hydrateRoot(host, <Inspector query="Width" />, {
        onRecoverableError: (error) => recoverable.push(error),
      });
    });
    expect(recoverable).toEqual([]);
    expect(section()).not.toHaveAttribute('hidden');
    expect(group()).not.toHaveAttribute('hidden');
    expect(host.querySelector('.ui-property-card')).not.toHaveAttribute('hidden');
    expect(status()).toBeEmptyDOMElement();
    const input = within(host).getByRole('textbox', { name: 'Width value' });
    await user.type(input, 'draft');
    await act(async () => app?.render(<Inspector query="Nothing" />));
    expect(section()).toHaveAttribute('hidden');
    expect(status()).toHaveTextContent('No properties match');
    await act(async () => app?.render(<Inspector query="Width" />));
    expect(within(host).getByRole('textbox', { name: 'Width value' })).toBe(input);
    expect(input).toHaveValue('draft');
    act(() => app?.unmount());
    host.remove();
  });

  it('UIC-PROPERTY-PANEL-4.4 server-renders a query nothing matches without announcing it yet', () => {
    expect(
      renderToString(
        <UiProvider locale="en-US">
          <PropertyScope query="zzz">
            <PropertySection title="Dimensions">
              <PropertyRow label="Width">1</PropertyRow>
            </PropertySection>
          </PropertyScope>
        </UiProvider>,
      ),
    ).not.toContain('No properties match');
    render(
      <PropertyScope query="zzz">
        <PropertySection title="Dimensions">
          <PropertyRow label="Width">1</PropertyRow>
        </PropertySection>
      </PropertyScope>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('No properties match');
    expect(document.querySelector('.ui-property-section')).toHaveAttribute('hidden');
  });

  it('UIC-PROPERTY-PANEL-4.8 leaves the rows of a popover opened from a row outside the filter', () => {
    const { rerender } = render(shadowPanel('shadow'));
    const popover = within(screen.getByRole('dialog', { name: 'Shadow details' }));
    expect(popover.getByText('Blur')).toBeVisible();
    expect(popover.getByText('Spread', { ignore: false })).toBeVisible();
    expect(popover.getByText('Offset')).not.toBeVisible();
    // A row that matches only inside the popover is no match of the panel.
    rerender(shadowPanel('blur'));
    expect(screen.getByText('No properties match “blur”', { exact: false })).toBeInTheDocument();
  });

  it('UIC-PROPERTY-PANEL-4.8 marks no text in a popover opened from a row', () => {
    render(
      <PropertyScope query="shadow">
        <PropertyRow label="Shadow">
          <PopoverTrigger isOpen>
            <Button>Edit</Button>
            <Popover title="Details">
              <TextMatch>Shadow color</TextMatch>
              <PropertyScope query="blur">
                <PropertyRow label="Blur">2</PropertyRow>
              </PropertyScope>
            </Popover>
          </PopoverTrigger>
        </PropertyRow>
      </PropertyScope>,
    );
    const marks = () => screen.getAllByRole('mark', { hidden: true });
    expect(marks().map((mark) => mark.textContent)).toEqual(['Shadow', 'Blur']);
    expect(screen.getByText('Shadow color')).toBeVisible();
  });
});
