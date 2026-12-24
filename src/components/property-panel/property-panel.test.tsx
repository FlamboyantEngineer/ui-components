import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { Key } from '../../core/props.js';
import { Checkbox } from '../checkbox/checkbox.js';
import { ColorSwatchPicker, ColorSwatchPickerItem } from '../color-swatch/color-swatch-picker.js';
import { Combobox } from '../combobox/combobox.js';
import { FacetList } from '../facet-list/facet-list.js';
import { Field, Fieldset, useFieldState } from '../field/field.js';
import { GridSizePicker } from '../grid-size-picker/grid-size-picker.js';
import { InlineEdit } from '../inline-edit/inline-edit.js';
import { SearchField } from '../search-field/search-field.js';
import { SegmentedChoice } from '../segmented-choice/segmented-choice.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../select-field/select.js';
import { Switch } from '../switch/switch.js';
import {
  PropertyCard,
  PropertyGroup,
  PropertyIconGroup,
  PropertyPanel,
  PropertyRow,
  PropertySection,
  PropertyStrip,
  PropertyStripCell,
} from './property-panel.js';
import { PropertyScope } from './property-scope.js';

function Controlled() {
  const [keys, setKeys] = useState<Set<Key>>(new Set());
  const [query, setQuery] = useState('');
  return (
    <>
      <button type="button" onClick={() => setKeys(new Set(['fill', 'stroke']))}>
        Expand all
      </button>
      <button type="button" onClick={() => setKeys(new Set())}>
        Collapse all
      </button>
      <button type="button" onClick={() => setQuery(query ? '' : 'width')}>
        Search
      </button>
      <PropertyPanel aria-label="Shape" expandedKeys={keys} onExpandedChange={setKeys}>
        <PropertyScope query={query}>
          <PropertySection id="fill" title="Fill">
            <PropertyRow label="Color">red</PropertyRow>
          </PropertySection>
          <PropertySection id="stroke" title="Stroke">
            <PropertyRow label="Width">1</PropertyRow>
          </PropertySection>
        </PropertyScope>
      </PropertyPanel>
    </>
  );
}

const triggers = () => screen.queryAllByRole('button', { expanded: true });

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      Count {count}
    </button>
  );
}

function Panel(props: {
  allowsMultipleExpanded?: boolean;
  defaultExpandedKeys?: Key[];
  expandedKeys?: Key[];
}) {
  return (
    <PropertyPanel aria-label="Shape" {...props}>
      <PropertySection id="main" title="Main">
        <PropertyRow label="Width">
          <input aria-label="Width value" />
        </PropertyRow>
        <PropertyCard title="Frame" defaultExpanded>
          <Counter />
        </PropertyCard>
      </PropertySection>
      <PropertySection id="more" title="More">
        <PropertyRow label="Depth">3</PropertyRow>
      </PropertySection>
    </PropertyPanel>
  );
}

function Name() {
  const state = useFieldState<string>({ defaultValue: 'Plum' });
  return (
    <Field state={state} label="Name">
      {(control) => (
        <input
          {...control}
          value={state.value}
          onChange={(event) => state.setValue(event.target.value)}
        />
      )}
    </Field>
  );
}

const controlledPanel = (expandedKeys?: string[]) => (
  <PropertyPanel aria-label="Shape" expandedKeys={expandedKeys} onExpandedChange={vi.fn()}>
    <PropertySection id="fill" title="Fill" defaultExpanded>
      red
    </PropertySection>
    <PropertySection id="stroke" title="Stroke">
      blue
    </PropertySection>
  </PropertyPanel>
);

/** A panel of an open and a closed section, an accordion while it allows one open alone. */
const twoSections = (allowsMultipleExpanded?: boolean) => (
  <PropertyPanel aria-label="Shape" allowsMultipleExpanded={allowsMultipleExpanded}>
    <PropertySection title="Fill">Red</PropertySection>
    <PropertySection title="Stroke" defaultExpanded={false}>
      Blue
    </PropertySection>
  </PropertyPanel>
);

describe('PropertyPanel', () => {
  it('UIC-PROPERTY-PANEL-1.1 is a named section with an optional header and a body', () => {
    const { container, rerender } = render(
      <PropertyPanel aria-label="Shape" header={<h2>Rectangle</h2>}>
        <p>Body</p>
      </PropertyPanel>,
    );
    const panel = screen.getByRole('region', { name: 'Shape' });
    expect(panel.tagName).toBe('SECTION');
    expect(panel).toHaveClass('ui-property-panel');
    expect(panel.children[0]).toHaveClass('ui-property-panel__header');
    expect(panel.children[0]).toContainElement(screen.getByRole('heading', { name: 'Rectangle' }));
    expect(panel.children[1]).toHaveClass('ui-property-panel__body');
    expect(panel.children[1]).toHaveTextContent('Body');
    expectHooksMatchSpec(container, 'PROPERTY-PANEL', {
      slots: ['ui-property-panel__header', 'ui-property-panel__body'],
    });

    rerender(
      <PropertyPanel aria-label="Shape" header={null}>
        <p>Body</p>
      </PropertyPanel>,
    );
    expect(container.querySelector('.ui-property-panel__header')).toBeNull();
  });

  it('UIC-PROPERTY-PANEL-1.2 publishes the label layout', () => {
    const { container, rerender } = render(<PropertyPanel aria-label="Shape">x</PropertyPanel>);
    const panel = container.firstElementChild;
    expect(panel).toHaveAttribute('data-label-layout', 'responsive');
    rerender(
      <PropertyPanel aria-label="Shape" labelLayout="inline">
        x
      </PropertyPanel>,
    );
    expect(panel).toHaveAttribute('data-label-layout', 'inline');
    expectHooksMatchSpec(container, 'PROPERTY-PANEL');
  });

  it('UIC-PROPERTY-PANEL-1.3 appends caller classes and forwards ids and data attributes on every member', () => {
    const { container } = render(
      <PropertyPanel
        aria-label="Shape"
        className="c-panel"
        id="panel"
        data-probe="panel"
        data-label-layout="x"
      >
        <PropertySection title="Fill" className="c-section" data-probe="section">
          <PropertyGroup title="Paint" className="c-group" id="group" data-probe="group">
            <PropertyRow label="Color" className="c-row" id="row" data-probe="row">
              <PropertyStrip className="c-strip" id="strip" data-probe="strip">
                <PropertyStripCell
                  letter="R"
                  label="Red"
                  className="c-cell"
                  id="cell"
                  data-probe="cell"
                >
                  <input aria-label="Red" />
                </PropertyStripCell>
              </PropertyStrip>
            </PropertyRow>
            <PropertyCard title="Pattern" className="c-card" data-probe="card">
              <PropertyRow label="Scale">1</PropertyRow>
            </PropertyCard>
          </PropertyGroup>
          <PropertyIconGroup aria-label="Tools" className="c-icons" id="icons" data-probe="icons">
            <button type="button">A</button>
          </PropertyIconGroup>
        </PropertySection>
      </PropertyPanel>,
    );
    const members = [
      ['panel', 'ui-property-panel', 'panel'],
      ['section', 'ui-property-section', undefined],
      ['group', 'ui-property-group', 'group'],
      ['row', 'ui-property-row', 'row'],
      ['strip', 'ui-property-strip', 'strip'],
      ['cell', 'ui-property-strip-cell', 'cell'],
      ['card', 'ui-property-card', undefined],
      ['icons', 'ui-property-icon-group', 'icons'],
    ] as const;
    for (const [probe, hook, id] of members) {
      const element = htmlElement(container.querySelector(`[data-probe="${probe}"]`));
      expect(element).toHaveClass(hook, `c-${probe}`);
      if (id) expect(element).toHaveAttribute('id', id);
    }
    expect(container.firstElementChild).toHaveAttribute('data-label-layout', 'responsive');
    expectHooksMatchSpec(container, 'PROPERTY-PANEL', { callerAttributes: ['data-probe'] });
  });

  it('UIC-PROPERTY-PANEL-3.4 names a group by its heading, or renders a plain run of rows', () => {
    const { container, rerender } = render(
      <PropertyGroup title="Paper">
        <PropertyRow label="Size">A4</PropertyRow>
      </PropertyGroup>,
    );
    const group = screen.getByRole('group', { name: 'Paper' });
    expect(group).toHaveClass('ui-property-group');
    expect(group.firstElementChild).toHaveClass('ui-property-group__heading');
    expectHooksMatchSpec(container, 'PROPERTY-PANEL', { slots: ['ui-property-group__heading'] });

    rerender(
      <PropertyGroup>
        <PropertyRow label="Size">A4</PropertyRow>
      </PropertyGroup>,
    );
    const plain = htmlElement(container.firstElementChild);
    expect(plain).not.toHaveAttribute('role');
    expect(plain).not.toHaveAttribute('aria-labelledby');
    expect(container.querySelector('.ui-property-group__heading')).toBeNull();
  });

  it('UIC-PROPERTY-PANEL-3.6 is a named group of icon buttons with a framing variant', () => {
    const { container, rerender } = render(
      <PropertyIconGroup aria-label="Alignment">
        <button type="button">Left</button>
        <button type="button">Right</button>
      </PropertyIconGroup>,
    );
    const group = screen.getByRole('group', { name: 'Alignment' });
    expect(group).toHaveClass('ui-property-icon-group');
    expect(group).toHaveAttribute('data-variant', 'separate');
    rerender(
      <PropertyIconGroup aria-label="Alignment" variant="segmented">
        <button type="button">Left</button>
      </PropertyIconGroup>,
    );
    expect(group).toHaveAttribute('data-variant', 'segmented');
    expectHooksMatchSpec(container, 'PROPERTY-PANEL');
  });

  it('UIC-PROPERTY-PANEL-1.4 gives sections their own state back when the panel stops being an accordion', async () => {
    const user = userEvent.setup();
    const { rerender } = render(twoSections());
    const fill = screen.getByRole('button', { name: 'Fill' });
    rerender(twoSections(false));
    await user.click(screen.getByRole('button', { name: 'Stroke' }));
    expect(fill).toHaveAttribute('aria-expanded', 'false');
    rerender(twoSections());
    expect(fill).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-PROPERTY-PANEL-1.4 opens one section at a time as an accordion', async () => {
    const onExpandedChange = vi.fn<(keys: Set<Key>) => void>();
    render(
      <PropertyPanel
        aria-label="Shape"
        allowsMultipleExpanded={false}
        defaultExpandedKeys={['fill']}
        onExpandedChange={onExpandedChange}
      >
        <PropertySection id="fill" title="Fill" persistKey="ignored.fill">
          <PropertyRow label="Color">red</PropertyRow>
        </PropertySection>
        <PropertySection id="stroke" title="Stroke">
          <PropertyCard title="Dash">
            <PropertyRow label="Gap">2</PropertyRow>
          </PropertyCard>
        </PropertySection>
      </PropertyPanel>,
    );
    const panel = screen.getByRole('region', { name: 'Shape' });
    expect(panel.querySelector('.ui-property-panel__body')).toHaveClass('ui-property-panel__body');
    const fill = screen.getByRole('button', { name: /Fill/ });
    const stroke = screen.getByRole('button', { name: /Stroke/ });
    expect(fill).toHaveAttribute('aria-expanded', 'true');
    expect(stroke).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(stroke);
    expect(stroke).toHaveAttribute('aria-expanded', 'true');
    expect(fill).toHaveAttribute('aria-expanded', 'false');
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['stroke']));
    // Cards keep their own state inside the panel's group.
    const dash = screen.getByRole('button', { name: /Dash/ });
    await userEvent.click(dash);
    expect(dash).toHaveAttribute('aria-expanded', 'true');
    expect(stroke).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-PROPERTY-PANEL-1.4 expands and collapses every section from controlled keys, a query still opening matches', async () => {
    render(<Controlled />);
    expect(triggers()).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(triggers()).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: /Fill/ }));
    expect(screen.getByRole('button', { name: /Fill/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /Stroke/ })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(triggers()).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.getByRole('button', { name: /Stroke/ })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.getByRole('button', { name: /Stroke/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('UIC-PROPERTY-PANEL-1.4 keeps the sections’ content when the panel starts or stops managing them', async () => {
    const errors = vi.spyOn(console, 'error');
    const user = userEvent.setup();
    const { rerender } = render(<Panel />);
    const input = screen.getByRole('textbox', { name: 'Width value' });
    await user.click(screen.getByRole('button', { name: 'Count 0' }));
    await user.type(input, 'Uncommitted width');
    const expectKept = () => {
      expect(screen.getByRole('textbox', { name: 'Width value', hidden: true })).toBe(input);
      expect(input).toHaveValue('Uncommitted width');
      expect(screen.getByRole('button', { name: 'Count 1', hidden: true })).toBeInTheDocument();
    };
    rerender(<Panel allowsMultipleExpanded={false} defaultExpandedKeys={['main']} />);
    expectKept();
    expect(input).toHaveFocus();
    expect(screen.getByRole('button', { name: /Main/ })).toHaveAttribute('aria-expanded', 'true');
    rerender(<Panel />);
    expectKept();
    rerender(<Panel expandedKeys={['main', 'more']} />);
    expectKept();
    expect(screen.getByRole('button', { name: /More/ })).toHaveAttribute('aria-expanded', 'true');
    rerender(<Panel allowsMultipleExpanded={false} />);
    expectKept();
    // An accordion without starting keys opens the first section that starts open.
    expect(screen.getByRole('button', { name: /Main/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /More/ })).toHaveAttribute('aria-expanded', 'false');
    rerender(<Panel />);
    expectKept();
    expect(screen.getByRole('button', { name: /Main/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Frame/ })).toHaveAttribute('aria-expanded', 'true');
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('UIC-PROPERTY-PANEL-1.4 manages for a listener alone, starting from each section’s defaultExpanded', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn<(keys: Set<Key>) => void>();
    render(
      <PropertyPanel aria-label="Shape" onExpandedChange={onExpandedChange}>
        <PropertySection id="fill" title="Fill">
          <PropertyRow label="Color">red</PropertyRow>
        </PropertySection>
        <PropertySection id="stroke" title="Stroke" defaultExpanded={false}>
          <PropertyRow label="Width">2</PropertyRow>
        </PropertySection>
      </PropertyPanel>,
    );
    const fill = screen.getByRole('button', { name: /Fill/ });
    const stroke = screen.getByRole('button', { name: /Stroke/ });
    expect(fill).toHaveAttribute('aria-expanded', 'true');
    expect(stroke).toHaveAttribute('aria-expanded', 'false');
    await user.click(stroke);
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['fill', 'stroke']));
    expect(stroke).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-PROPERTY-PANEL-1.4 server-renders the sections that start open when the panel manages them', () => {
    const sections = (
      <>
        <PropertySection id="fill" title="Fill">
          <PropertyRow label="Color">red</PropertyRow>
        </PropertySection>
        <PropertySection id="stroke" title="Stroke" defaultExpanded={false}>
          <PropertyRow label="Width">2</PropertyRow>
        </PropertySection>
      </>
    );
    for (const panel of [
      <PropertyPanel key="listener" aria-label="Shape" onExpandedChange={() => {}}>
        {sections}
      </PropertyPanel>,
      <PropertyPanel key="accordion" aria-label="Shape" allowsMultipleExpanded={false}>
        {sections}
      </PropertyPanel>,
    ]) {
      const view = renderToString(panel);
      expect([...view.matchAll(/aria-expanded="(\w+)"/g)].map((match) => match[1])).toEqual([
        'true',
        'false',
      ]);
      expect(view).toContain('red');
    }
  });

  it('UIC-PROPERTY-PANEL-1.4 opens only the first of several keys as an accordion, and reports nothing for it', () => {
    const onExpandedChange = vi.fn<(keys: Set<Key>) => void>();
    const keys = ['fill', 'stroke'];
    const panel = (
      <PropertyPanel
        aria-label="Shape"
        allowsMultipleExpanded={false}
        expandedKeys={keys}
        onExpandedChange={onExpandedChange}
      >
        <PropertySection id="fill" title="Fill">
          <PropertyRow label="Color">red</PropertyRow>
        </PropertySection>
        <PropertySection id="stroke" title="Stroke">
          <PropertyRow label="Width">2</PropertyRow>
        </PropertySection>
      </PropertyPanel>
    );
    const { rerender } = render(panel);
    rerender(panel);
    expect(screen.getByRole('button', { name: /Fill/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Stroke/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('UIC-PROPERTY-PANEL-1.4 changes nothing for allowsMultipleExpanded at its default', () => {
    render(
      <PropertyPanel aria-label="Shape" allowsMultipleExpanded>
        <PropertySection id="fill" title="Fill">
          <PropertyRow label="Color">red</PropertyRow>
        </PropertySection>
        <PropertySection id="stroke" title="Stroke" defaultExpanded={false}>
          <PropertyRow label="Width">2</PropertyRow>
        </PropertySection>
      </PropertyPanel>,
    );
    expect(screen.getByRole('button', { name: /Fill/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Stroke/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('UIC-PROPERTY-PANEL-1.5 disables or locks every field inside and keeps sections browsable', async () => {
    const content = (
      <PropertySection title="General">
        <PropertyRow label="Name row">
          <Name />
        </PropertyRow>
      </PropertySection>
    );
    const { container, rerender } = render(
      <PropertyPanel aria-label="Shape" isDisabled>
        {content}
      </PropertyPanel>,
    );
    const panel = screen.getByRole('region', { name: 'Shape' });
    expect(panel).toHaveAttribute('data-disabled', 'true');
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeDisabled();
    expectHooksMatchSpec(container, 'PROPERTY-PANEL');
    const trigger = screen.getByRole('button', { name: /General/ });
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger);

    rerender(
      <PropertyPanel aria-label="Shape" isReadOnly>
        {content}
      </PropertyPanel>,
    );
    expect(panel).toHaveAttribute('data-readonly', 'true');
    expect(panel).not.toHaveAttribute('data-disabled');
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(input).toHaveAttribute('readonly');
    await userEvent.type(input, 'x');
    expect(input).toHaveValue('Plum');

    rerender(
      <Fieldset legend="Locked" isDisabled>
        <PropertyPanel aria-label="Shape">{content}</PropertyPanel>
      </Fieldset>,
    );
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeDisabled();
  });

  it('UIC-FIELD-10.2 keeps the search of a panel inside a read-only panel usable', async () => {
    const user = userEvent.setup();
    render(
      <PropertyPanel aria-label="Page" isReadOnly>
        <PropertyPanel aria-label="Shape" isSearchable>
          <PropertyRow label="Width">4</PropertyRow>
          <PropertyRow label="Height">3</PropertyRow>
        </PropertyPanel>
      </PropertyPanel>,
    );
    const search = screen.getByRole('searchbox');
    await user.type(search, 'wid');
    expect(search).toHaveValue('wid');
    // The match is marked inside the kept row's label.
    expect(screen.getByText('Wid')).toBeVisible();
    expect(screen.getByText('Height')).not.toBeVisible();
  });

  it('UIC-PROPERTY-PANEL-1.5 UIC-FIELD-10.2 keeps the value of every plain control of a read-only panel', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <PropertyPanel aria-label="Shape" isReadOnly>
        <PropertyRow label="Snapping">
          <Switch onChange={onChange}>Snap</Switch>
        </PropertyRow>
        <Checkbox onChange={onChange}>Lock</Checkbox>
        <SegmentedChoice
          aria-label="Side"
          options={[
            { id: 'left', label: 'Left' },
            { id: 'right', label: 'Right' },
          ]}
          defaultValue="left"
          onChange={onChange}
        />
        <SearchField label="Find" defaultValue="pear" onChange={onChange} />
        <Combobox
          aria-label="Fruit"
          defaultItems={[{ id: 'plum', label: 'Plum' }]}
          onInputChange={onChange}
          onChange={onChange}
        />
        <FacetList
          label="Colors"
          isFilterable
          options={[
            { value: 'red', label: 'Red' },
            { value: 'blue', label: 'Blue' },
          ]}
          onChange={onChange}
        />
        <Select aria-label="Size" value="s" onChange={onChange}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem id="s" label="Small" />
            <SelectItem id="m" label="Medium" />
          </SelectContent>
        </Select>
        <InlineEdit label="Caption" value="A pear" onSave={onChange} />
        <ColorSwatchPicker aria-label="Swatches" onChange={onChange}>
          <ColorSwatchPickerItem color="#ff0000" colorName="Red" />
        </ColorSwatchPicker>
        <GridSizePicker aria-label="Table size" onSelect={onChange} />
        <Switch isReadOnly={false}>Preview</Switch>
      </PropertyPanel>,
    );

    await user.click(screen.getByRole('switch', { name: 'Snap' }));
    await user.click(screen.getByRole('checkbox', { name: 'Lock' }));
    await user.click(screen.getByRole('radio', { name: 'Left' }));
    await user.keyboard('{ArrowRight}');
    await user.type(screen.getByRole('searchbox', { name: 'Find' }), 'x{Escape}');
    await user.type(screen.getByRole('combobox', { name: 'Fruit' }), 'pl{Enter}');
    await user.click(screen.getByRole('checkbox', { name: 'Red' }));
    await user.click(screen.getByRole('button', { name: /Size/ }));
    expect(screen.queryByRole('option', { name: 'Medium' })).not.toBeInTheDocument();
    await user.keyboard('{ArrowRight}m');
    await user.click(screen.getByRole('button', { name: /Caption/ }));
    expect(screen.queryByRole('textbox', { name: 'Caption' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Red' }));
    await user.click(screen.getByRole('gridcell', { name: /2.*3/ }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('switch', { name: 'Snap' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Left' })).toBeChecked();
    expect(screen.getByRole('radiogroup', { name: 'Side' })).toHaveAttribute(
      'aria-readonly',
      'true',
    );
    expect(screen.getByRole('searchbox', { name: 'Find' })).toHaveValue('pear');
    const locked = [
      'switch',
      'checkbox',
      'segmented-choice',
      'search-field',
      'combobox',
      'facet-list',
      'select-field__select',
      'inline-edit',
      'color-swatch-picker',
      'grid-size-picker',
    ];
    for (const name of locked) {
      expect(container.querySelector(`.ui-${name}`), name).toHaveAttribute('data-readonly', 'true');
    }

    const search = screen.getByRole('searchbox', { name: /Colors/ });
    await user.type(search, 'bl');
    expect(search).toHaveValue('bl');
    expect(screen.queryByRole('checkbox', { name: 'Red' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Preview' }));
    expect(screen.getByRole('switch', { name: 'Preview' })).toBeChecked();
  });

  it('UIC-COMPOSITION-5.1 UIC-PROPERTY-PANEL-1.4 keeps the expanded sections once the host lets go of them', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = render(controlledPanel(['stroke']));
    rerender(controlledPanel());
    expect(triggers()).toEqual([screen.getByRole('button', { name: 'Stroke' })]);
  });
});
