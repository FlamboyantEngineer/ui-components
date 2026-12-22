import { useState } from 'react';
import type { FieldLabelLayout, FieldStateOptions } from '../../src/components/field/field.js';
import { type FieldMenuEntry, FieldMenus } from '../../src/components/field/menus/index.js';
import { Form } from '../../src/components/form/form.js';
import {
  SelectField,
  type SelectFieldItem,
  type SelectFieldLoader,
  type SelectFieldOption,
  type SelectFieldSelectionMode,
} from '../../src/components/select-field/select-field.js';
import { MinusGlyph, PlusGlyph } from '../../src/core/glyphs.js';
import type { Key } from '../../src/core/props.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { fieldLayouts, type FieldStateName, fieldStates } from './field-states.js';
import { LabOutput } from './lab-output.js';
import { BulkMembershipEditor } from './select-field-bulk.js';
import { ChangeFit, ChangeMatrix } from './select-field-changes.js';
import { ComposedSelect } from './select-field-composed.js';
import { LongDescribed } from './select-field-long-cases.js';
import { OpenStates } from './select-field-open-cases.js';
import { Paged } from './select-field-paged.js';
import { StyledValueField, TriggerRefField } from './select-field-trigger-cases.js';
import { iconsChoices } from './select-icons.js';
import { nativeChoices } from './select-native.js';
import { treeChoices } from './select-tree.js';

const fruit: SelectFieldOption[] = [
  { id: 'apple', label: 'Apple', description: 'Crisp and sweet', icon: PlusGlyph },
  { id: 'pear', label: 'Pear', icon: MinusGlyph },
  { id: 'plum', label: 'Plum', description: 'Out of season', isDisabled: true },
  { id: 'fig', label: 'Fig' },
  { id: 'quince', label: 'Quince' },
];

const orchard: SelectFieldOption[] = [
  'Apricot',
  'Banana',
  'Cherry',
  'Damson',
  'Elderberry',
  'Feijoa',
  'Guava',
  'Huckleberry',
  'Jujube',
  'Kiwi',
  'Lime',
  'Mango',
  'Nectarine',
  'Olive',
].map((label) => ({ id: label.toLowerCase(), label }));

const cities: SelectFieldOption[] = [
  'Paris',
  'Lima',
  'Oslo',
  'Cairo',
  'Quito',
  'Hanoi',
  'Dakar',
  'Perth',
  'Turin',
  'Lisbon',
  'Ottawa',
  'Nairobi',
].map((name) => ({ id: name.toLowerCase(), label: name, description: 'City' }));

const produce: SelectFieldItem[] = [
  { id: 'any', label: 'Anything in season' },
  {
    id: 'fruit',
    label: 'Fruit',
    options: [
      { id: 'apple', label: 'Apple', icon: PlusGlyph },
      { id: 'pear', label: 'Pear', icon: MinusGlyph },
      { id: 'plum', label: 'Plum', isDisabled: true },
    ],
  },
  {
    id: 'vegetables',
    label: 'Vegetables',
    options: [
      { id: 'kale', label: 'Kale', description: 'Leafy' },
      { id: 'leek', label: 'Leek' },
      { id: 'beet', label: 'Beet' },
    ],
  },
  { id: 'pantry', options: [{ id: 'salt', label: 'Salt' }] },
];

const people: SelectFieldOption[] = [
  { id: 'maria', label: 'Maria Santos', description: 'Design' },
  { id: 'jon', label: 'Jon Berg', description: 'Research' },
  { id: 'lena', label: 'Lena Ortiz', description: 'Support' },
  { id: 'sam', label: 'Sam Okafor', description: 'Finance' },
];

const numbered: SelectFieldOption[] = Array.from({ length: 5000 }, (_, index) => ({
  id: `item-${index + 1}`,
  label: `Item ${index + 1}`,
}));

function stateProps<T>(state: FieldStateName, value: T, committedValue: T): FieldStateOptions<T> {
  const props: Record<FieldStateName, FieldStateOptions<T>> = {
    resting: { defaultValue: value },
    required: { isRequired: true },
    dirty: { committedValue },
    invalid: {
      defaultValue: value,
      validate: () => ({ severity: 'error', message: 'Choose a fruit in season.' }),
    },
    warning: {
      defaultValue: value,
      validate: () => ({ severity: 'warning', message: 'Apples are bruised.' }),
    },
    pending: { defaultValue: value, isPending: true },
    'read-only': { defaultValue: value, isReadOnly: true },
    disabled: { defaultValue: value, isDisabled: true },
  };
  return props[state];
}

/**
 * A select whose dirty state starts from a controlled value that differs from the committed one;
 * `chips-inside` is a multiple select that draws its chips inside its frame.
 */
function MatrixField({
  state,
  mode,
  layout,
}: {
  state: FieldStateName;
  mode: SelectFieldSelectionMode | 'chips-inside';
  layout: FieldLabelLayout;
}) {
  const [value, setValue] = useState<Key | Key[] | null>(
    mode === 'single' ? 'apple' : ['apple', 'fig'],
  );
  const single = stateProps<Key | null>(state, 'apple', 'pear');
  const multiple = stateProps<Key[]>(state, ['apple', 'fig'], ['apple', 'pear']);
  if (state === 'dirty') {
    if (Array.isArray(value)) {
      multiple.value = value;
      multiple.onChange = setValue;
    } else {
      single.value = value;
      single.onChange = setValue;
    }
  }
  const selection =
    mode === 'single'
      ? { selectionMode: 'single' as const, ...single }
      : { selectionMode: 'multiple' as const, ...multiple };
  return (
    <SelectField
      label="Fruit"
      labelLayout={layout}
      chipPlacement={mode === 'chips-inside' ? 'inside' : undefined}
      showRestoreButton
      options={fruit}
      {...selection}
    />
  );
}

function Picking() {
  const [committed, setCommitted] = useState<Key | null>(null);
  return (
    <>
      <SelectField
        label="Fruit"
        options={fruit}
        description="Icons, descriptions and a disabled option."
        onCommit={setCommitted}
        data-lab-field="single"
      />
      <LabOutput name="Committed">{committed === null ? 'none' : String(committed)}</LabOutput>
    </>
  );
}

/** The committed value is the saved one: the edit stays dirty until Save commits it. */
function Chips() {
  const [committed, setCommitted] = useState<Key[]>(['apple', 'pear']);
  const [value, setValue] = useState<Key[]>(['pear', 'fig']);
  return (
    <>
      <SelectField
        label="Basket"
        selectionMode="multiple"
        options={fruit}
        value={value}
        onChange={setValue}
        committedValue={committed}
        description="Fig was added and Apple removed since the last save."
        showRestoreButton
        data-lab-field="multiple"
      />
      <button type="button" onClick={() => setCommitted(value)}>
        Save
      </button>
      <LabOutput name="Value">{value.join(', ') || 'none'}</LabOutput>
      <SelectField
        label="Basket, chips inside"
        selectionMode="multiple"
        chipPlacement="inside"
        options={fruit}
        value={value}
        onChange={setValue}
        committedValue={committed}
        data-lab-field="chips-inside"
      />
    </>
  );
}

function Search() {
  const [calls, setCalls] = useState(0);
  // Written inline on purpose: a new loader each render is not a new search source.
  const loadItems = async (query: string) => {
    setCalls((count) => count + 1);
    await new Promise((resolve) => {
      setTimeout(resolve, 300);
    });
    return cities.filter((city) => city.label.toLowerCase().includes(query.toLowerCase()));
  };
  return (
    <>
      <SelectField
        label="Cities"
        selectionMode="multiple"
        options={[]}
        loadItems={loadItems}
        minSearchLength={2}
        placeholder="Search cities"
        data-lab-field="search"
      />
      <LabOutput name="Searches">{calls}</LabOutput>
    </>
  );
}

const loadCategories: SelectFieldLoader = async (query) =>
  'unassigned'.includes(query.toLowerCase()) ? [{ id: '', label: 'Unassigned' }] : [];

function RequiredRemoteChoice() {
  const [submitted, setSubmitted] = useState(false);
  return (
    <Form
      aria-label="Required category"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
      }}
    >
      <SelectField
        label="Category"
        name="category"
        options={[]}
        loadItems={loadCategories}
        minSearchLength={0}
        searchDelay={0}
        emptyLabel="No selection"
        isRequired
        onChange={() => setSubmitted(false)}
      />
      <button type="submit">Save category</button>
      <LabOutput name="Category submission">{submitted ? 'Saved' : 'Not saved'}</LabOutput>
    </Form>
  );
}

function Groups() {
  const [committed, setCommitted] = useState('none');
  return (
    <>
      <SelectField
        label="Produce"
        options={produce}
        defaultValue="kale"
        description="Options under headings; the last group has no heading."
        onCommit={(value) => setCommitted(value === null ? 'none' : String(value))}
        data-lab-field="groups"
      />
      <SelectField
        label="Pantry"
        selectionMode="multiple"
        options={produce}
        isFilterable
        description="Filtering hides the groups that no longer match."
        data-lab-field="groups-filter"
      />
      <LabOutput name="Group committed">{committed}</LabOutput>
    </>
  );
}

function Custom() {
  return (
    <SelectField
      label="Owner"
      options={people}
      defaultValue="jon"
      description="Each option draws initials and two lines of text."
      renderOption={(option, { isSelected }) => (
        <span data-lab-option={String(option.id)}>
          <strong aria-hidden="true">
            {option.label
              .split(' ')
              .map((part) => part[0])
              .join('')}
          </strong>{' '}
          {option.label} — {option.description}
          {isSelected ? ' ✓' : ''}
        </span>
      )}
      data-lab-field="custom"
    />
  );
}

function Limits() {
  const [basket, setBasket] = useState<Key[]>(['apple']);
  const [kept, setKept] = useState<Key[]>(['apple']);
  return (
    <>
      <SelectField
        label="Snack"
        options={fruit}
        defaultValue="pear"
        isClearable
        description="The cross clears the value in one press."
        data-lab-field="clearable"
      />
      <SelectField
        label="Two fruits"
        selectionMode="multiple"
        options={fruit}
        value={basket}
        onChange={setBasket}
        maxValues={2}
        isClearable
        description="At most two; the other options disable once two are chosen."
        data-lab-field="limited"
      />
      <LabOutput name="Basket">{basket.join(', ') || 'none'}</LabOutput>
      <SelectField
        label="One kept fruit"
        selectionMode="multiple"
        options={fruit}
        value={kept}
        onChange={setKept}
        committedValue={['retired']}
        maxValues={1}
        description="The committed value is no longer listed; it cannot be restored while one fruit is chosen."
        showRestoreButton
        data-lab-field="limited-missing"
      />
    </>
  );
}

/** Locking an open select closes it for good, so unlocking does not reopen it. */
function Locking() {
  const [isLocked, setLocked] = useState(false);
  const [openChanges, setOpenChanges] = useState<string[]>([]);
  return (
    <>
      <SelectField
        label="Lockable"
        options={fruit}
        isDisabled={isLocked}
        onOpenChange={(open) => setOpenChanges((changes) => [...changes, String(open)])}
        data-lab-field="lockable"
      />
      <button
        type="button"
        onClick={() => {
          // The delay leaves time to open the select, which a press outside would close.
          if (isLocked) setLocked(false);
          else window.setTimeout(() => setLocked(true), 1000);
        }}
      >
        {isLocked ? 'Unlock' : 'Lock in 1 s'}
      </button>
      <LabOutput name="Open changes">{openChanges.join(', ') || 'none'}</LabOutput>
    </>
  );
}

const menu: FieldMenuEntry[] = ['clear', 'reset', 'set-default', 'help'];

function FormSubmission() {
  const [entries, setEntries] = useState('none');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setEntries(
          [...data.entries()].map(([name, entry]) => `${name}=${String(entry)}`).join(' '),
        );
      }}
    >
      <SelectField label="Fruit" name="fruit" options={fruit} defaultValue="pear" />
      <SelectField
        label="Basket"
        name="basket"
        selectionMode="multiple"
        options={fruit}
        defaultValue={['apple', 'fig']}
      />
      <button type="submit">Submit</button>
      <LabOutput name="Form">{entries}</LabOutput>
    </form>
  );
}

const paragraphStyles: SelectFieldOption[] = [
  { id: 'body', label: 'Body text', shortcut: 'Ctrl+Alt+0', tooltip: 'Body text (Ctrl+Alt+0)' },
  {
    id: 'heading-1',
    label: 'Heading 1',
    description: 'Chapter titles',
    shortcut: 'Ctrl+Alt+1',
    tooltip: 'Heading 1 (Ctrl+Alt+1)',
  },
  {
    id: 'heading-2',
    label: 'Heading 2',
    shortcut: 'Ctrl+Alt+2',
    tooltip: 'Heading 2 (Ctrl+Alt+2)',
  },
  { id: 'quote', label: 'Quote' },
];

mountLab(
  <>
    <LabSection title="Controlled select parts">
      <ComposedSelect />
    </LabSection>
    {treeChoices}
    {iconsChoices}
    {nativeChoices}
    <div data-lab-family="list">
      <LabSection
        title="Primitive keys"
        description="Numeric and text ids that read alike remain distinct choices."
      >
        <SelectField
          label="Primitive keys"
          options={[
            { id: 1, label: 'Numeric' },
            { id: '1', label: 'Textual' },
          ]}
          selectionMode="multiple"
          defaultValue={[1, '1']}
          name="typed-keys"
        />
      </LabSection>
      <LabSection
        title="Layouts and states"
        description="A single select in every label layout and state. The dirty cell shows the previous value."
      >
        <StateMatrix
          axes={{ state: fieldStates, layout: fieldLayouts }}
          render={({ state, layout }) => (
            <MatrixField state={state} mode="single" layout={layout} />
          )}
        />
      </LabSection>
      <LabSection
        title="Changes against the saved value"
        description="Each select starts with an unsaved edit: a changed value, an empty value filled, a value emptied, long values, and a multiple value with additions and removals. changeLayout places the struck-through saved value before the current one (inline), on its own line above it (stacked), or nowhere (hidden), where only the dirty border, the restore button and Reset remain. A removed value's own restore button puts back that one value; the field's restore button, and Reset in its context menu (right-click, or Shift+F10), put back the whole saved value."
      >
        <ChangeMatrix />
      </LabSection>
      <LabSection
        title="Changes in narrow columns"
        description="Long saved and current values with an error, at three sizes and two label layouts in a 240px column: neither value overlaps the other or leaves the column."
      >
        <ChangeFit />
      </LabSection>
      <LabSection
        title="Selection modes"
        description="Single and multiple selects in every state, and a multiple select with its chips inside the frame, whose frame shows the dirty and validation marks."
      >
        <StateMatrix
          axes={{ state: fieldStates, mode: ['single', 'multiple', 'chips-inside'] }}
          render={({ state, mode }) => (
            <MatrixField state={state} mode={mode} layout="label-control" />
          )}
        />
      </LabSection>
      <LabSection
        title="Picking"
        description="Press the trigger or use the arrow keys; Enter picks."
      >
        <Picking />
      </LabSection>
      <LabSection
        title="Chips"
        description="A multiple select keeps its list open while toggling and shows its values as chips: below the trigger by default, or inside the field's frame with chipPlacement inside."
      >
        <Chips />
      </LabSection>
      <LabSection
        title="Filtering"
        description="More than 10 options filter inside the open list; typing on the closed trigger starts the filter. Escape cancels the filtered list without changing the value."
      >
        <SelectField
          label="Orchard"
          options={orchard}
          defaultValue="kiwi"
          data-lab-field="filter"
        />
      </LabSection>
      <LabSection
        title="Bulk memberships"
        description="Apple belongs to both records; Pear and disabled Plum belong only to the first. useSelectMembership cycles Pear from mixed to selected for all, removed for all, then back to mixed, and reports added, removed and retained keys; the preview applies them, so each record keeps its untouched memberships. Clear removes the chosen options and leaves locked Plum alone."
      >
        <BulkMembershipEditor />
      </LabSection>
      <LabSection
        title="Shortcuts"
        description="Each style shows its keyboard chord at the end of its row, in the reader's platform notation; the chords are display only. Hover a style, or move to it with the arrow keys, for its hint beside the list; Quote has none."
      >
        <SelectField
          label="Paragraph style"
          options={paragraphStyles}
          defaultValue="body"
          data-lab-field="shortcuts"
        />
      </LabSection>
      <LabSection title="Search" description="Options load as you type at least 2 characters.">
        <Search />
      </LabSection>
      <LabSection
        title="Required remote choice"
        description="Unassigned is a real option with an empty-text ID and can be saved. No selection clears the value and blocks Save category."
      >
        <RequiredRemoteChoice />
      </LabSection>
      <LabSection
        title="Width"
        description="The trigger fits its widest complete option label, capped at the column width. Choose the long label and hover or focus it to reveal its complete text in a tooltip."
      >
        <div data-lab-column="320" style={{ width: 320 }}>
          <SelectField
            label="Short"
            options={fruit.slice(0, 2)}
            data-lab-field="short"
            popoverProps={{ 'data-popup-density': 'compact' }}
          />
          <SelectField
            label="Long"
            options={[
              ...fruit,
              { id: 'long', label: 'A considerably longer option label than the column' },
            ]}
            data-lab-field="long"
          />
        </div>
      </LabSection>
      <LabSection title="Empty choice" description="A first option that chooses no value.">
        <SelectField label="Fruit" options={fruit} emptyLabel="None" defaultValue="fig" />
      </LabSection>
      <LabSection
        title="Field menu"
        description="The field's context menu: right-click the field or press Shift+F10 on its trigger. Clear empties it, Reset puts back the committed value (Apple) and Set to default the default (Pear); Help follows."
      >
        <FieldMenus menu={menu}>
          <SelectField
            label="Fruit"
            options={fruit}
            defaultValue="pear"
            committedValue="apple"
            help="Right-click the field, or press Shift+F10 in it, for its menu."
          />
        </FieldMenus>
      </LabSection>
      <LabSection title="Groups" description="Headed sections of options.">
        <Groups />
      </LabSection>
      <LabSection title="Custom options" description="renderOption draws each option's content.">
        <Custom />
      </LabSection>
      <LabSection title="Clearing and limits" description="A clear button and a maximum of values.">
        <Limits />
      </LabSection>
      <LabSection
        title="Locking while open"
        description="A select that turns disabled while open closes and reports it; unlocking leaves it closed."
      >
        <Locking />
      </LabSection>
      <LabSection
        title="Open state"
        description="The host holds whether each list or tree is open: Open opens it, and Close and the locks wait two seconds so you can open it first. Each request the select makes (the trigger, Escape, a pick, locking) shows before the host grants it. A select that locks while open closes and asks the host to close, so unlocking leaves it closed. The last two mount a select that opens on its first render."
      >
        <OpenStates />
      </LabSection>
      <LabSection
        title="Virtualized"
        description="5,000 options, virtualized by themselves above 100: only those in view render, and the arrow keys, Home and End reach any."
      >
        <SelectField
          label="Number"
          options={numbered}
          isFilterable={false}
          defaultValue="item-1"
          data-lab-field="virtualized"
        />
      </LabSection>
      <LabSection
        title="Long list with descriptions"
        description="300 options, some with a second line; the 251st is chosen. Opening the list shows it, and End shows the last one."
      >
        <LongDescribed />
      </LabSection>
      <LabSection
        title="Paged search"
        description="Results load a page at a time as the list scrolls."
      >
        <Paged />
      </LabSection>
      <LabSection title="Forms" description="A named select publishes its values to its form.">
        <FormSubmission />
      </LabSection>
      <LabSection
        title="Trigger ref"
        description="The button returns focus to the select's trigger through its ref."
      >
        <TriggerRefField />
      </LabSection>
      <LabSection
        title="Value drawn in its own font"
        description="The page draws a chosen heading's name bold and larger; the select measures its labels again in that font, so Heading shows whole."
      >
        <StyledValueField />
      </LabSection>
    </div>
  </>,
);
