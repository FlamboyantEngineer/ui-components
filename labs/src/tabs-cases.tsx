import { useEffect, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import type { MenuEntry } from '../../src/components/menu/menu.js';
import {
  type TabMove,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../../src/components/tabs/tabs.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { LinkGlyph, StarGlyph } from '../../src/core/glyphs.js';
import type { Key } from '../../src/core/props.js';

interface Meal {
  id: string;
  name: string;
}

const MEALS: Meal[] = [
  { id: 'meal-1', name: 'Breakfast' },
  { id: 'meal-2', name: 'Lunch' },
  { id: 'meal-3', name: 'Dinner' },
];

const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

function KeyPanels({ items }: { items: readonly { id: Key; label: string }[] }) {
  return (
    <>
      {items.map((item) => (
        <TabsContent key={`${typeof item.id}:${item.id}`} id={item.id}>
          {item.label} panel
        </TabsContent>
      ))}
    </>
  );
}

export function TypedKeyTabs() {
  const [selected, setSelected] = useState<Key>(1);
  const items = [
    { id: 1, label: 'Numeric' },
    { id: '1', label: 'Text' },
    { id: 'a b', label: 'Spaced' },
    { id: 'ab', label: 'Compact' },
  ];
  return (
    <div data-lab-demo="typed-tab-keys">
      <Tabs selectedKey={selected} onSelectionChange={setSelected}>
        <TabsList aria-label="Typed tab keys">
          {items.map((item) => (
            <TabsTrigger key={`${typeof item.id}:${item.id}`} id={item.id}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <KeyPanels items={items} />
      </Tabs>
      <p data-lab-output="selected">
        Selected {typeof selected}: {JSON.stringify(selected)}
      </p>
    </div>
  );
}

export function DisabledRemovalTabs() {
  const [disabledKeys] = useState(() => ['summer'].values());
  const [isDisabled, setDisabled] = useState(false);
  const [removed, setRemoved] = useState('(none)');
  return (
    <div data-lab-demo="disabled-removal">
      <Button onPress={() => setDisabled(!isDisabled)}>Toggle disabled tabs</Button>
      <Tabs isDisabled={isDisabled} disabledKeys={disabledKeys}>
        <TabsList
          aria-label="Removable seasons"
          onRemove={(keys) => setRemoved([...keys].join(', '))}
        >
          <TabsTrigger id="spring">Spring</TabsTrigger>
          <TabsTrigger id="summer">Summer</TabsTrigger>
          <TabsTrigger id="autumn" isDisabled>
            Autumn
          </TabsTrigger>
        </TabsList>
        <TabsContent id="spring">Spring details.</TabsContent>
        <TabsContent id="summer">Summer details.</TabsContent>
        <TabsContent id="autumn">Autumn details.</TabsContent>
      </Tabs>
      <p data-lab-output="removed">Remove requested: {removed}</p>
    </div>
  );
}

/** The tabs in their new order after `move`, as an owner applies a reported move. */
function applyMove(meals: readonly Meal[], move: TabMove): Meal[] {
  const moving = meals.find((meal) => meal.id === move.key);
  const rest = meals.filter((meal) => meal.id !== move.key);
  const index = rest.findIndex((meal) => meal.id === move.targetKey);
  if (!moving || index < 0) return [...meals];
  const at = move.position === 'before' ? index : index + 1;
  return [...rest.slice(0, at), moving, ...rest.slice(at)];
}

/** The tabs with a copy of `key` after it. */
function duplicate(meals: readonly Meal[], key: Key, id: string): Meal[] {
  const index = meals.findIndex((meal) => meal.id === key);
  const source = meals[index];
  if (!source) return [...meals];
  return [
    ...meals.slice(0, index + 1),
    { id, name: `${source.name} copy` },
    ...meals.slice(index + 1),
  ];
}

/** Keeps the last tab: its menu's Delete is unavailable. */
function keepLastTab(count: number) {
  return (_key: Key, standard: readonly MenuEntry[]) =>
    count > 1
      ? standard
      : standard.map((entry) => (entry.id === 'delete' ? { ...entry, isDisabled: true } : entry));
}

/**
 * Tabs the reader renames (double click, F2 or the menu), reorders (drag or Alt+Arrow), duplicates,
 * deletes and adds; names must be unique.
 */
export function MealTabs() {
  const [meals, setMeals] = useState(MEALS);
  const [selected, setSelected] = useState<Key>('meal-1');
  const [nextId, setNextId] = useState(4);
  const takeId = () => {
    setNextId(nextId + 1);
    return `meal-${nextId}`;
  };
  const remove = (keys: Set<Key>) => {
    const remaining = meals.filter((meal) => !keys.has(meal.id));
    if (remaining.length === 0) return;
    setMeals(remaining);
    if (keys.has(selected) && remaining[0]) setSelected(remaining[0].id);
  };
  return (
    <div data-lab-demo="meals" style={{ width: 480 }}>
      <Tabs selectedKey={selected} onSelectionChange={setSelected}>
        <TabsList
          aria-label="Meals"
          onRename={(key, name) =>
            setMeals(meals.map((meal) => (meal.id === key ? { ...meal, name } : meal)))
          }
          validateName={(key, name) =>
            meals.some((meal) => meal.id !== key && meal.name.toLowerCase() === name.toLowerCase())
              ? `There is already a ${name} tab.`
              : null
          }
          onReorder={(move) => setMeals(applyMove(meals, move))}
          onDuplicate={(key) => setMeals(duplicate(meals, key, takeId()))}
          onRemove={remove}
          onAdd={() => {
            const id = takeId();
            setMeals([...meals, { id, name: `Meal ${meals.length + 1}` }]);
            setSelected(id);
          }}
          getMenuItems={keepLastTab(meals.length)}
        >
          {meals.map((meal) => (
            <TabsTrigger key={meal.id} id={meal.id}>
              {meal.name}
            </TabsTrigger>
          ))}
        </TabsList>
        {meals.map((meal) => (
          <TabsContent key={meal.id} id={meal.id}>
            Recipes for {meal.name.toLowerCase()}.
          </TabsContent>
        ))}
      </Tabs>
      <p data-lab-output="meals">Tabs: {meals.map((meal) => meal.name).join(', ')}</p>
    </div>
  );
}

/** Vertical tabs that reorder with Alt+ArrowUp and Alt+ArrowDown. */
export function VerticalReorderTabs() {
  const [seasons, setSeasons] = useState(SEASONS.map((name) => ({ id: name, name })));
  return (
    <div data-lab-demo="seasons">
      <Tabs orientation="vertical">
        <TabsList aria-label="Seasons" onReorder={(move) => setSeasons(applyMove(seasons, move))}>
          {seasons.map((season) => (
            <TabsTrigger key={season.id} id={season.id}>
              {season.name}
            </TabsTrigger>
          ))}
        </TabsList>
        {seasons.map((season) => (
          <TabsContent key={season.id} id={season.id}>
            Produce in {season.name.toLowerCase()}.
          </TabsContent>
        ))}
      </Tabs>
      <p data-lab-output="seasons">Order: {seasons.map((season) => season.name).join(', ')}</p>
    </div>
  );
}

/** Tabs that remember their selection through the provider's storage, across a remount. */
export function RememberedTabs() {
  const [mount, setMount] = useState(0);
  return (
    <div data-lab-demo="remembered">
      <Tabs key={mount} persistKey="lab-tabs-remembered" defaultSelectedKey="Summer">
        <TabsList aria-label="Remembered seasons">
          {SEASONS.map((name) => (
            <TabsTrigger key={name} id={name}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {SEASONS.map((name) => (
          <TabsContent key={name} id={name}>
            Remembered: {name}.
          </TabsContent>
        ))}
      </Tabs>
      <Button variant="secondary" size="sm" onPress={() => setMount(mount + 1)}>
        Remount
      </Button>
    </div>
  );
}

/** Renameable tabs with a menu that lock themselves a second after Lock is pressed. */
export function LockingTabs() {
  const [names, setNames] = useState(['Soup', 'Salad', 'Stew']);
  const [isLocked, setLocked] = useState(false);
  const [isLocking, setLocking] = useState(false);
  const [last, setLast] = useState('none');
  useEffect(() => {
    if (!isLocking) return undefined;
    // Lab-only stand-in for the host locking the tabs while the reader edits one.
    const timer = setTimeout(() => {
      setLocking(false);
      setLocked(true);
    }, 1000);
    return () => clearTimeout(timer);
  }, [isLocking]);
  return (
    <div data-lab-demo="locking" style={{ width: 420 }}>
      <p>
        <Button onPress={() => setLocking(true)} isDisabled={isLocked || isLocking}>
          Lock in a second
        </Button>{' '}
        <Button onPress={() => setLocked(false)} isDisabled={!isLocked}>
          Unlock
        </Button>
      </p>
      <Tabs isDisabled={isLocked}>
        <TabsList
          aria-label="Courses"
          onRename={(key, name) => {
            setLast(`renamed ${String(key)}`);
            setNames((current) => current.map((item) => (item === key ? name : item)));
          }}
          onRemove={(keys) => {
            setLast(`deleted ${[...keys].join(', ')}`);
            setNames((current) => current.filter((item) => !keys.has(item)));
          }}
          getMenuItems={(_key, standard) => standard}
        >
          {names.map((name) => (
            <TabsTrigger key={name} id={name}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {names.map((name) => (
          <TabsContent key={name} id={name}>
            The {name.toLowerCase()} course.
          </TabsContent>
        ))}
      </Tabs>
      <p data-lab-output="locking">Last change: {last}</p>
    </div>
  );
}

/** Renameable tabs whose list gains or drops its scroll buttons a second after Switch is pressed. */
export function SwitchingTabs() {
  const [names, setNames] = useState(['Morning', 'Noon', 'Evening']);
  const [hasButtons, setButtons] = useState(false);
  const [isSwitching, setSwitching] = useState(false);
  useEffect(() => {
    if (!isSwitching) return undefined;
    // Lab-only stand-in for the host changing the list's presentation during an edit.
    const timer = setTimeout(() => {
      setSwitching(false);
      setButtons((current) => !current);
    }, 1000);
    return () => clearTimeout(timer);
  }, [isSwitching]);
  return (
    <div data-lab-demo="switching" style={{ width: 420 }}>
      <p>
        <Button onPress={() => setSwitching(true)} isDisabled={isSwitching}>
          Switch scroll buttons in a second
        </Button>
      </p>
      <Tabs>
        <TabsList
          aria-label="Times"
          scrollButtons={hasButtons}
          onRename={(key, name) =>
            setNames((current) => current.map((item) => (item === key ? name : item)))
          }
        >
          {names.map((name) => (
            <TabsTrigger key={name} id={name}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {names.map((name) => (
          <TabsContent key={name} id={name}>
            The {name.toLowerCase()} plan.
          </TabsContent>
        ))}
      </Tabs>
      <p data-lab-output="switching">Times: {names.join(', ')}</p>
    </div>
  );
}

interface Page {
  id: string;
  name: string;
}

const PAGES: Page[] = [
  { id: 'page-1', name: 'Notes' },
  { id: 'page-2', name: 'Budget' },
  { id: 'page-3', name: 'Itinerary' },
];

const longPageName = 'Itinerary for the long weekend by the coast';

/** The name a tab shows: an empty name falls back to Untitled so the tab keeps a label. */
function tabName(name: string): string {
  return name.trim() === '' ? 'Untitled' : name;
}

/**
 * A field beside the tabs renames the selected tab as the reader types. Each tab keeps its key, so
 * its selection and its panel's draft survive every keystroke.
 */
export function LiveRenameTabs() {
  const [pages, setPages] = useState(PAGES);
  const [selected, setSelected] = useState<Key>('page-1');
  const current = pages.find((page) => page.id === selected) ?? pages[0];
  const rename = (name: string) =>
    setPages((all) => all.map((page) => (page.id === current?.id ? { ...page, name } : page)));
  return (
    <div data-lab-demo="live-rename" style={{ display: 'grid', gap: 12, width: 360 }}>
      <TextField
        label="Selected tab name"
        description="Renames the selected tab as you type. An empty name shows Untitled."
        value={current?.name ?? ''}
        onChange={rename}
      />
      <p style={{ display: 'flex', gap: 8, margin: 0 }}>
        <Button size="sm" onPress={() => rename(longPageName)}>
          Use a long name
        </Button>
        <Button size="sm" onPress={() => rename('Q3')}>
          Use a short name
        </Button>
      </p>
      <Tabs selectedKey={selected} onSelectionChange={setSelected}>
        <TabsList aria-label="Pages">
          {pages.map((page) => (
            <TabsTrigger key={page.id} id={page.id}>
              {tabName(page.name)}
            </TabsTrigger>
          ))}
        </TabsList>
        {pages.map((page) => (
          <TabsContent key={page.id} id={page.id}>
            <TextField label={`Draft for ${tabName(page.name)}`} multiline />
          </TabsContent>
        ))}
      </Tabs>
      <p data-lab-output="live-rename">
        Key {String(selected)}: {tabName(current?.name ?? '')}
      </p>
    </div>
  );
}

/**
 * Tabs whose menu draws the standard actions with the host's icons, one of them without, beside a
 * custom entry with an icon and one without (UIC-TABS-3.5).
 */
export function IconMenuTabs() {
  const [names, setNames] = useState(['North', 'South', 'East']);
  const [last, setLast] = useState('none');
  return (
    <div data-lab-demo="icon-menu" style={{ width: 420 }}>
      <Tabs>
        <TabsList
          aria-label="Regions"
          onRename={(key, name) => {
            setLast(`renamed ${String(key)}`);
            setNames((current) => current.map((item) => (item === key ? name : item)));
          }}
          onRemove={(keys) => {
            setLast(`deleted ${[...keys].join(', ')}`);
            setNames((current) => current.filter((item) => !keys.has(item)));
          }}
          menuIcons={{ rename: StarGlyph, delete: null }}
          getMenuItems={(key, standard) => [
            ...standard,
            { type: 'separator', id: 'own' },
            {
              id: 'link',
              label: 'Copy link',
              icon: LinkGlyph,
              onAction: () => setLast(`linked ${String(key)}`),
            },
            { id: 'note', label: 'Add a note', onAction: () => setLast(`noted ${String(key)}`) },
          ]}
        >
          {names.map((name) => (
            <TabsTrigger key={name} id={name}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {names.map((name) => (
          <TabsContent key={name} id={name}>
            The {name.toLowerCase()} region.
          </TabsContent>
        ))}
      </Tabs>
      <p data-lab-output="icon-menu">Last change: {last}</p>
    </div>
  );
}
