import { useCallback, useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  Combobox,
  type ComboboxEntry,
  ComboboxField,
  type ComboboxItem,
  type ComboboxLoader,
  type ComboboxOption,
} from '../../src/components/combobox/combobox.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import {
  CalendarGlyph,
  DocumentGlyph,
  EditGlyph,
  FolderGlyph,
  LinkGlyph,
  PlusGlyph,
} from '../../src/core/glyphs.js';
import type { Key } from '../../src/core/props.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { ComposedCombobox } from './combobox-composed.js';
import { LongDescribed, PagesPastHundred } from './combobox-long-cases.js';
import { NarrowRows } from './combobox-narrow-cases.js';
import { ChangeReasons } from './combobox-reason-cases.js';
import { LabForm, MountOnDemand } from './lab-form.js';
import { LabOutput } from './lab-output.js';
import { ShadowRootApp } from './shadow-root-host.js';

const sizes = ['xs', 'sm', 'md', 'lg'] as const;
const states = ['resting', 'with value', 'disabled', 'read-only', 'invalid', 'loading'] as const;

const fruit: ComboboxItem[] = [
  { id: 'apple', label: 'Apple', description: 'Crisp and sweet', icon: PlusGlyph },
  { id: 'banana', label: 'Banana' },
  { id: 'cherry', label: 'Cherry' },
  {
    id: 'citrus',
    label: 'Citrus',
    options: [
      { id: 'lemon', label: 'Lemon' },
      { id: 'lime', label: 'Lime', isDisabled: true },
      { id: 'orange', label: 'Orange' },
    ],
  },
];

const cities: ComboboxOption[] = [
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
].map((name) => ({ id: name.toLowerCase(), label: name }));

function Picking() {
  const [chosen, setChosen] = useState<Key | null>(null);
  return (
    <>
      <ComboboxField
        label="Fruit"
        description="Type to filter, or open the list with Arrow Down."
        defaultItems={fruit}
        onChange={setChosen}
      />
      <p>
        Chosen:{' '}
        <output data-lab-output="chosen">{chosen === null ? 'none' : String(chosen)}</output>
      </p>
    </>
  );
}

/** Suggestions for `query`, as a server would return them. */
function findCities(query: string): ComboboxOption[] {
  const needle = query.toLowerCase();
  return cities.filter((city) => city.label.toLowerCase().includes(needle));
}

/** Each keystroke asks for suggestions; they arrive only when the reader delivers them. */
function Remote() {
  const [items, setItems] = useState<ComboboxOption[]>(cities);
  const [request, setRequest] = useState<string | null>(null);
  return (
    <div>
      <ComboboxField
        label="City"
        variant="search"
        placeholder="Search cities"
        description="Suggestions wait for Deliver suggestions."
        items={items}
        loadingState={request !== null ? 'loading' : undefined}
        allowsCustomValue
        onInputChange={(text) => setRequest(text)}
      />
      <p>
        <Button
          size="sm"
          data-lab-action="deliver"
          isDisabled={request === null}
          onPress={() => {
            setItems(findCities(request ?? ''));
            setRequest(null);
          }}
        >
          Deliver suggestions
        </Button>{' '}
        Waiting for: <output data-lab-output="request">{request ?? 'nothing'}</output>
      </p>
    </div>
  );
}

/** The cities as a single-use generator, which the combobox reads once. */
function* listCities(): Generator<ComboboxOption> {
  yield* cities;
}

function Multiple() {
  const [chosen, setChosen] = useState<Key[]>(['lima', 'oslo']);
  const [source] = useState(listCities);
  return (
    <>
      <ComboboxField
        label="Cities"
        size="xs"
        selectionMode="multiple"
        defaultItems={source}
        value={chosen}
        onChange={setChosen}
        description="Pick several; remove a chip with its button or Backspace."
      />
      <p>
        Chosen: <output data-lab-output="cities">{chosen.map(String).join(', ') || 'none'}</output>
      </p>
    </>
  );
}

function Creatable() {
  // Zürich is written with a combining mark: typing it composed finds it and offers no Add row.
  const [options, setOptions] = useState<ComboboxOption[]>(() => [
    ...cities.slice(0, 5),
    { id: 'zurich', label: 'Zu\u0308rich' },
  ]);
  const [chosen, setChosen] = useState<Key | null>(null);
  return (
    <>
      <ComboboxField
        label="Destination"
        items={options}
        value={chosen}
        onChange={setChosen}
        onCreateOption={(text) => {
          const id = text.toLowerCase();
          setOptions((current) => [...current, { id, label: text }]);
          setChosen(id);
        }}
        description="Type a city that is not listed, then choose Add."
      />
      <p>
        Destination:{' '}
        <output data-lab-output="destination">{chosen === null ? 'none' : String(chosen)}</output>
      </p>
    </>
  );
}

const aids = ['highlight matches', 'auto highlight', 'inline completion'] as const;

const manyCities: ComboboxOption[] = Array.from({ length: 5000 }, (_, index) => ({
  id: `city-${index + 1}`,
  label: `${cities[index % cities.length]?.label ?? 'City'} ${index + 1}`,
}));

/** Suggestions that load 20 more, after a short wait, each time the end of the list comes into view. */
function Paged() {
  const [count, setCount] = useState(20);
  const [isLoading, setIsLoading] = useState(false);
  return (
    <>
      <Combobox
        aria-label="Paged city"
        items={manyCities.slice(0, count)}
        loadingState={isLoading ? 'loadingMore' : undefined}
        onLoadMore={() => {
          if (isLoading || count >= 100) return;
          setIsLoading(true);
          setTimeout(() => {
            setCount((current) => current + 20);
            setIsLoading(false);
          }, 500);
        }}
      />
      <p>
        Loaded: <output data-lab-output="loaded">{count}</output>
      </p>
    </>
  );
}

const regions = new Map<string, string>([
  ['paris', 'europe'],
  ['lima', 'americas'],
  ['oslo', 'europe'],
  ['cairo', 'africa'],
  ['quito', 'americas'],
  ['hanoi', 'asia'],
  ['dakar', 'africa'],
  ['perth', 'oceania'],
  ['turin', 'europe'],
  ['lisbon', 'europe'],
  ['ottawa', 'americas'],
  ['nairobi', 'africa'],
]);

const regionChoices = [
  { id: 'europe', label: 'Europe' },
  { id: 'americas', label: 'Americas' },
  { id: 'africa', label: 'Africa' },
];

/** Resolves after `milliseconds` unless `signal` aborts first. */
function delay(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, milliseconds);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
}

/**
 * Searches cities as a server would, after 400 milliseconds, within the chosen regions; "offline"
 * fails. Recently used cities show before typing, and the region filters sit in the list header.
 */
function RemoteSearch() {
  const [filters, setFilters] = useState<string[]>([]);
  const [chosen, setChosen] = useState<Key | null>(null);
  const [searches, setSearches] = useState<string[]>([]);
  const loadItems = useCallback<ComboboxLoader>(
    async (query, signal) => {
      setSearches((previous) => [...previous, query]);
      await delay(400, signal);
      if (query === 'offline') throw new Error('The server is unreachable.');
      return findCities(query).filter(
        (city) => filters.length === 0 || filters.includes(regions.get(String(city.id)) ?? ''),
      );
    },
    [filters],
  );
  return (
    <>
      <ComboboxField
        label="Search city"
        variant="search"
        description="Type at least 2 letters; filter by region in the list."
        minSearchLength={2}
        searchDelay={300}
        loadItems={loadItems}
        searchKey={filters.join(' ')}
        items={[{ id: 'recent', label: 'Recently used', options: cities.slice(0, 2) }]}
        emptyState={'No city matches; try another region.'}
        listHeader={
          <SegmentedChoice
            aria-label="Regions"
            selectionMode="multiple"
            size="sm"
            sizing="content"
            options={regionChoices}
            value={filters}
            onChange={setFilters}
          />
        }
        onChange={setChosen}
      />
      <p>
        Chosen:{' '}
        <output data-lab-output="remote">{chosen === null ? 'none' : String(chosen)}</output>{' '}
        Searches: <output data-lab-output="searches">{searches.join(', ') || 'none'}</output>
      </p>
    </>
  );
}

/** Pages repeat one city and the section ID while new entries arrive. */
const loadRemotePage: ComboboxLoader = async (query, signal, cursor) => {
  await delay(250, signal);
  const matches = findCities(query);
  const section = { id: 'matches', label: 'Matching cities' };
  if (cursor === undefined) {
    return {
      items: [{ ...section, options: matches.slice(0, 1) }],
      cursor: matches.length > 1 ? 'more' : undefined,
    };
  }
  return { items: [{ ...section, options: matches }] };
};

function RemotePages() {
  const [isMounted, setMounted] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setMounted(true)} disabled={isMounted}>
        Mount remote combobox
      </button>
      {isMounted ? (
        <Combobox
          aria-label="City pages"
          loadItems={loadRemotePage}
          defaultInputValue="li"
          defaultOpen
        />
      ) : null}
    </>
  );
}

/** A text filter in the list header narrows the suggestions by their first letter. */
function HeaderFilter() {
  const [prefix, setPrefix] = useState('');
  const shown = cities.filter((city) => city.label.toLowerCase().startsWith(prefix.toLowerCase()));
  return (
    <Combobox
      aria-label="City by first letters"
      items={shown}
      listHeader={
        <TextField
          label="Starts with"
          size="sm"
          value={prefix}
          onChange={setPrefix}
          data-lab-field="header-filter"
        />
      }
    />
  );
}

/** The caller holds the open state; buttons outside open and close the list. */
function ControlledOpen() {
  const [isOpen, setIsOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [showFocused, setShowFocused] = useState(false);
  return (
    <>
      <Combobox
        aria-label="Controlled fruit"
        defaultItems={fruit}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        inputRef={input}
      />
      <p>
        <Button size="sm" data-lab-action="toggle-open" onPress={() => setIsOpen(!isOpen)}>
          {isOpen ? 'Close the list' : 'Open the list'}
        </Button>{' '}
        <Button size="sm" data-lab-action="focus-input" onPress={() => input.current?.focus()}>
          Focus the input
        </Button>{' '}
        <Button size="sm" data-lab-action="mount-focused" onPress={() => setShowFocused(true)}>
          Add a field that focuses itself
        </Button>{' '}
        Open: <output data-lab-output="open">{String(isOpen)}</output>
      </p>
      {showFocused ? (
        <Combobox aria-label="Focused on mount" defaultItems={fruit} autoFocus />
      ) : null}
    </>
  );
}

/** A combobox its host locks a second after a press, so the reader can open the list first. */
function LockWhileOpen() {
  const [isLocked, setIsLocked] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div data-lab-case="lock-while-open">
      <p>
        <Button size="sm" onPress={() => window.setTimeout(() => setIsLocked(true), 1000)}>
          Disable in a second
        </Button>{' '}
        <Button size="sm" onPress={() => setIsLocked(false)}>
          Enable
        </Button>{' '}
        Open: <output data-lab-output="open">{String(isOpen)}</output>
      </p>
      <Combobox
        aria-label="Lockable fruit"
        defaultItems={fruit}
        isDisabled={isLocked}
        onOpenChange={setIsOpen}
      />
    </div>
  );
}

const fileTypes: ComboboxOption[] = [
  { id: 'notes', label: 'Notes', icon: EditGlyph },
  { id: 'links', label: 'Links', icon: LinkGlyph },
  { id: 'events', label: 'Events', icon: CalendarGlyph },
  { id: 'folders', label: 'Folders', icon: FolderGlyph },
];

const countries = new Map<string, string>([
  ['paris', 'France'],
  ['lima', 'Peru'],
  ['oslo', 'Norway'],
  ['cairo', 'Egypt'],
  ['quito', 'Ecuador'],
]);

function RememberedChips() {
  const [icon, setIcon] = useState<'file' | 'folder'>('file');
  const [isListed, setListed] = useState(true);
  return (
    <div data-lab-demo="remembered-chips">
      <Combobox
        aria-label="Saved types"
        selectionMode="multiple"
        items={
          isListed
            ? [{ id: 'notes', label: 'Notes', icon: icon === 'file' ? DocumentGlyph : FolderGlyph }]
            : []
        }
        defaultValue={['notes']}
      />
      <Button size="sm" onPress={() => setIcon(icon === 'file' ? 'folder' : 'file')}>
        Change icon
      </Button>{' '}
      <Button size="sm" onPress={() => setListed(!isListed)}>
        {isListed ? 'Hide suggestions' : 'Show suggestions'}
      </Button>
    </div>
  );
}

const triggers = ['input', 'focus', 'manual'] as const;
const emptyLists = ['shown', 'suppressed'] as const;

/**
 * One opening rule: when the list opens (`menuTrigger`) and whether a query that matches nothing
 * still opens it to say so (`allowsEmptyCollection`). Each open change shows below.
 */
function OpeningRule({
  trigger,
  emptyList,
}: {
  trigger: (typeof triggers)[number];
  emptyList: (typeof emptyLists)[number];
}) {
  const [changes, setChanges] = useState<string[]>([]);
  return (
    <>
      <Combobox
        aria-label={`Fruit, ${trigger}, empty ${emptyList}`}
        defaultItems={fruit}
        menuTrigger={trigger}
        allowsEmptyCollection={emptyList === 'shown'}
        onOpenChange={(isOpen) =>
          setChanges((list) => [...list.slice(-3), isOpen ? 'open' : 'closed'])
        }
      />
      <LabOutput name={`Opened ${trigger} ${emptyList}`}>{changes.join(', ') || 'none'}</LabOutput>
    </>
  );
}

/** A list open from its first render, uncontrolled: the reader closes it like any other. */
function InitiallyOpen() {
  const [changes, setChanges] = useState<string[]>([]);
  return (
    <MountOnDemand label="an initially open combobox">
      <Combobox
        aria-label="Fruit, open at first"
        defaultItems={fruit}
        defaultOpen
        onOpenChange={(isOpen) => setChanges((list) => [...list, isOpen ? 'open' : 'closed'])}
      />
      <LabOutput name="Opened at first">{changes.join(', ') || 'none'}</LabOutput>
    </MountOnDemand>
  );
}

/** Earlier search results the current suggestions no longer list, named by the caller. */
const archivedTypes: ComboboxOption[] = [
  { id: 'ledger', label: 'Ledger', icon: DocumentGlyph },
  { id: 'archive', label: 'Archive', icon: FolderGlyph },
];

/**
 * Chosen ids the suggestions do not list: `knownOptions` names them, with their icons, in the
 * input and the chips, without offering them as suggestions.
 */
function KnownOptions() {
  const [single, setSingle] = useState<Key | null>('ledger');
  const [several, setSeveral] = useState<Key[]>(['ledger', 'archive']);
  return (
    <div data-lab-demo="known-options">
      <Combobox
        aria-label="Saved type"
        items={fileTypes}
        knownOptions={archivedTypes}
        value={single}
        onChange={setSingle}
      />
      <Combobox
        aria-label="Saved types"
        selectionMode="multiple"
        items={fileTypes}
        knownOptions={archivedTypes}
        value={several}
        onChange={setSeveral}
      />
      <LabOutput name="Known single">{single === null ? 'none' : String(single)}</LabOutput>
      <LabOutput name="Known several">{several.map(String).join(', ') || 'none'}</LabOutput>
    </div>
  );
}

/** A required, named pick: the form submits the chosen id and refuses to submit without one. */
function RequiredPick() {
  return (
    <LabForm label="Fruit order">
      <Combobox aria-label="Fruit to order" name="fruit" defaultItems={fruit} isRequired />
    </LabForm>
  );
}

/** A required field that takes a listed city or any typed name, and reports each commit. */
function RequiredCustomCity() {
  const [committed, setCommitted] = useState<ComboboxEntry>(null);
  return (
    <LabForm label="Trip">
      <ComboboxField
        label="City"
        name="city"
        defaultItems={cities}
        allowsCustomValue
        isRequired
        showRestoreButton
        onCommit={setCommitted}
      />
      <LabOutput name="Committed city">
        {committed === null
          ? 'none'
          : 'id' in committed
            ? `id ${String(committed.id)}`
            : `text ${committed.text}`}
      </LabOutput>
    </LabForm>
  );
}

/** The cities each chips case starts with: none, one, or enough to wrap in a narrow column. */
const chipValues = new Map<string, string[]>([
  ['none', []],
  ['one', ['paris']],
  ['many', ['paris', 'lima', 'oslo', 'cairo']],
  ['right to left', ['paris', 'lima', 'oslo', 'cairo']],
]);

mountLab(
  <>
    <LabSection title="Multiple combobox parts">
      <ComposedCombobox />
    </LabSection>
    <LabSection
      title="Primitive keys"
      description="Numeric and text ids that read alike remain distinct choices."
    >
      <Combobox
        aria-label="Primitive keys"
        defaultItems={[
          { id: 1, label: 'Numeric' },
          { id: '1', label: 'Textual' },
        ]}
        selectionMode="multiple"
        defaultValue={[1, '1']}
        name="typed-keys"
      />
    </LabSection>
    <LabSection title="Variants, sizes and states" description="Each cell is a live combobox.">
      <StateMatrix
        axes={{ variant: ['default', 'search'], state: states, size: sizes }}
        render={({ variant, state, size }) => (
          <Combobox
            aria-label={`${variant} ${state} ${size}`}
            variant={variant}
            size={size}
            defaultItems={fruit}
            placeholder="Pick a fruit"
            {...(state === 'resting' ? {} : { defaultInputValue: 'Apple' })}
            isDisabled={state === 'disabled'}
            isReadOnly={state === 'read-only'}
            isInvalid={state === 'invalid'}
            loadingState={state === 'loading' ? 'loading' : undefined}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Narrow rows"
      description="Comboboxes in flex and grid rows 300 pixels wide, beside a text field, empty and with a chosen value and its clear button: each field stays inside the width it is given."
    >
      <NarrowRows />
    </LabSection>
    <LabSection
      title="Picking"
      description="Options with an icon and a description, a section and a disabled option. Enter picks the highlighted option."
    >
      <Picking />
    </LabSection>
    <LabSection
      title="Asynchronous suggestions"
      description="Typing asks for cities and marks the field busy until you deliver the suggestions; any typed city is kept."
    >
      <Remote />
    </LabSection>
    <LabSection
      title="Chips by size"
      description="A multiple combobox shows its chosen options as chips at every size. In a 240px column, with no chip, one or many that wrap, and right to left, the list button stays at the trailing edge, centred in the field; typed text adds the clear button beside it."
    >
      <StateMatrix
        axes={{ chips: ['none', 'one', 'many', 'right to left'], size: sizes }}
        render={({ chips, size }) => (
          <div style={{ width: 240 }} dir={chips === 'right to left' ? 'rtl' : undefined}>
            <Combobox
              aria-label={`Cities ${chips} ${size}`}
              size={size}
              selectionMode="multiple"
              defaultItems={cities}
              defaultValue={chipValues.get(chips)}
            />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Multiple selection"
      description="Typed search text stays until a choice is made. Picking keeps the list open and adds a chip; the chips are a tag group. The suggestions come from a generator, read once."
    >
      <Multiple />
    </LabSection>
    <LabSection
      title="Adding an option"
      description="Text that no option has as label offers an Add row, which adds the city and selects it. Zürich is listed with a combining mark, so typing zürich offers no Add row."
    >
      <Creatable />
    </LabSection>
    <LabSection
      title="Typing aids"
      description="Marked matches, the first match highlighted so Enter picks it, and inline completion of text typed at the end; an edit inside the text keeps its caret."
    >
      <StateMatrix
        axes={{ aid: aids }}
        render={({ aid }) => (
          <Combobox
            aria-label={`Fruit with ${aid}`}
            defaultItems={fruit}
            highlightMatches={aid === 'highlight matches'}
            autoHighlight={aid === 'auto highlight'}
            completesInline={aid === 'inline completion'}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Locked while open"
      description="Press Disable in a second, then open the list: when the field turns disabled the list closes and reports it, and enabling the field again leaves it closed until it is opened."
    >
      <LockWhileOpen />
    </LabSection>
    <LabSection
      title="Virtualized list"
      description="5000 cities, virtualized by themselves above 100: only the options in view render."
    >
      <Combobox aria-label="Any city" defaultItems={manyCities} />
    </LabSection>
    <LabSection
      title="Long list with descriptions"
      description="300 places, some with a second line; End shows the last one."
    >
      <LongDescribed />
    </LabSection>
    <LabSection
      title="Pages past 100"
      description="Fifty places a page, 200 in all: the list keeps its place as each page arrives."
    >
      <PagesPastHundred />
    </LabSection>
    <LabSection
      title="Loading more"
      description="Scrolling to the end of the list shows a loading row, then 20 more cities, up to 100."
    >
      <Paged />
    </LabSection>
    <LabSection
      title="Custom options"
      description="Each option draws its city with its country, and marks the focused one."
    >
      <Combobox
        aria-label="Capital"
        defaultItems={cities.slice(0, 5)}
        renderOption={(option, { isFocused }) => (
          <span data-lab-option="">
            <strong>{option.label}</strong> · {countries.get(String(option.id))}
            {isFocused ? ' ←' : ''}
          </span>
        )}
      />
    </LabSection>
    <LabSection
      title="Open on focus"
      description="Tab from Capital above: the list opens after the page scrolls the focused field into view and keeps keyboard navigation in the input."
    >
      <Combobox aria-label="Fruit on focus" defaultItems={fruit} menuTrigger="focus" />
    </LabSection>
    <LabSection
      title="Remote search"
      description="Recently used cities before typing; searches after a pause, with region filters in the list header. Type offline to see a failed search."
    >
      <RemoteSearch />
    </LabSection>
    <LabSection
      title="Overlapping remote pages"
      description="Mount the combobox to search its initial query. The next page repeats a city and its section. Each city appears once. Escape closes the list and stops any search in progress."
    >
      <RemotePages />
    </LabSection>
    <LabSection
      title="Filter in the list header"
      description="Click the text field above the list and type: it keeps focus and narrows the cities. Escape first puts back a filter you have not confirmed with Enter, and the list stays open; Escape on a confirmed filter closes the list and returns to the combobox. The header ends 6px below the field, with no empty message line, populated or empty."
    >
      <HeaderFilter />
    </LabSection>
    <LabSection
      title="Open state"
      description="The list opens and closes from outside; the input can be focused through its ref."
    >
      <ControlledOpen />
    </LabSection>
    <LabSection
      title="Opening rules"
      description="Type a query that matches nothing, such as zz, in each: an input list opens as you type, a focus list opens as the input takes focus, and a manual list opens only from the button or Arrow Down, never from typing. A suppressed empty list stays closed instead of saying nothing matches. Each open change shows below its picker."
    >
      <StateMatrix
        axes={{ empty: emptyLists, trigger: triggers }}
        render={({ trigger, empty }) => <OpeningRule trigger={trigger} emptyList={empty} />}
      />
      <InitiallyOpen />
    </LabSection>
    <LabSection
      title="Known options"
      description="Ledger and Archive are chosen but missing from the suggestions: knownOptions names them, with their icons, in the input and the chips, and opening the lists offers only the current suggestions."
    >
      <KnownOptions />
    </LabSection>
    <LabSection
      title="Required pick in a form"
      description="Submit with nothing picked: the browser blocks it. Pick a fruit and submit: the form sends its id under fruit; Reset clears it."
    >
      <RequiredPick />
    </LabSection>
    <LabSection
      title="Required typed city in a form"
      description="Type a city that is not listed, such as Paris, and press Enter or leave the field: the typed text is the field's value, so the form submits it under city. Pick a listed city instead and the value is its id. Submit while the field is empty: the field shows that a value is required."
    >
      <RequiredCustomCity />
    </LabSection>
    <LabSection title="Chips with icons" description="Each chip leads with its option's icon.">
      <Combobox
        aria-label="Types"
        selectionMode="multiple"
        defaultItems={fileTypes}
        defaultValue={['notes', 'events']}
      />
    </LabSection>
    <LabSection
      title="Remembered chips"
      description="Change the selected option’s icon, then hide its suggestions: the chip retains its latest label and icon until removed."
    >
      <RememberedChips />
    </LabSection>
    <LabSection
      title="Change reasons"
      description="Each callback reports why it ran: typing apart from the label a pick writes, a pick apart from a chip removal or the clear button, and a dismissal apart from a pick."
    >
      <ChangeReasons />
    </LabSection>
    <LabSection
      title="Numeric labels"
      description="An option description of zero is drawn and read like any other content."
    >
      <div data-lab-demo="zero">
        <Combobox
          aria-label="Zero"
          defaultItems={[
            { id: 'pears', label: 'Pears', description: 0 },
            { id: 'figs', label: 'Figs' },
          ]}
        />
      </div>
    </LabSection>
    <LabSection
      title="Inside a shadow root"
      description="A multiple combobox named by aria-labelledby inside an open shadow root. The page outside holds another element with the same id; the chips are named from the heading inside the shadow root. The combobox is read-only: React Aria describes chip remove buttons from the outer document."
    >
      <p id="shadow-cities-heading" hidden>
        Unrelated heading
      </p>
      <ShadowRootApp demo="shadow-combobox">
        <p id="shadow-cities-heading">Cities to visit</p>
        <Combobox
          aria-labelledby="shadow-cities-heading"
          selectionMode="multiple"
          defaultItems={cities}
          defaultValue={['lisbon']}
          // React Aria describes chip remove buttons with a node in the outer document, which a
          // reference from inside a shadow root cannot reach, so this demo keeps its chips fixed.
          isReadOnly
        />
      </ShadowRootApp>
    </LabSection>
  </>,
);
