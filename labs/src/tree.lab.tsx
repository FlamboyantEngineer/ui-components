import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  Tree,
  type TreeCurrentMark,
  type TreeItemState,
  type TreeMarks,
} from '../../src/components/tree/tree.js';
import type { Key } from '../../src/core/props.js';
import { UiProvider } from '../../src/core/provider.js';
import {
  applyTreeMove,
  getVisibleTreeRows,
  resolveTreeMove,
  type TreeMove,
} from '../../src/utils/index.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { LabHelperCalls } from './lab-helper-calls.js';
import { HeadedPanelTree, LongPanelTree, PopoverTree } from './long-collection-cases.js';
import { RowMenu } from './row-menu.js';
import {
  ExpansionMenuTree,
  RefreshTree,
  ReplacedBranchTree,
  RowActionsTree,
  SelectMatchesTree,
} from './tree-action-cases.js';
import {
  CheckboxTree,
  FilterTree,
  InPlaceRenameTree,
  LoadingTree,
  MultipleReorderTree,
  NestedTree,
  PrimitiveTree,
} from './tree-cases.js';
import { DraftTree, VirtualDraftTree } from './tree-draft-cases.js';
import { ModalTree } from './tree-modal-case.js';
import {
  AutomaticVirtualizingTree,
  CallerFilterTree,
  RequiredSelectionTree,
  TallRowsTree,
} from './tree-option-cases.js';
import { AsyncRenameTree, LiveRenameTree, LockedRenameTree } from './tree-rename-lock.js';
import { RevealTreeRows } from './tree-reveal-cases.js';
import { SectionsTree, VirtualSectionsTree } from './tree-sections-cases.js';
import { StatusTree } from './tree-status-cases.js';

interface Entry {
  id: string;
  name: string;
  href?: string;
  children?: Entry[];
}

const folder = (id: string, name: string, children: Entry[] = []): Entry => ({
  id,
  name,
  children,
});
function file(id: string, name: string, href?: string): Entry {
  const entry: Entry = { id, name };
  if (href) entry.href = href;
  return entry;
}

const LIBRARY: Entry[] = [
  folder('recipes', 'Recipes', [
    file('soup', 'Tomato soup.txt'),
    file('bread', 'Sourdough bread with a long overnight rise.txt'),
    folder('desserts', 'Desserts', [file('tart', 'Lemon tart.txt'), file('flan', 'Flan.txt')]),
  ]),
  folder('travel', 'Travel', [file('lisbon', 'Lisbon.pdf'), file('oslo', 'Oslo.pdf')]),
  file('budget', 'Budget.xlsx'),
  file('archive', 'Archive.zip'),
];

const ALL_FOLDERS = ['recipes', 'desserts', 'travel'];

function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
      <path d="M3 7.5V18a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V9a1.5 1.5 0 0 0-1.5-1.5h-7.1L10.5 5H4.5A1.5 1.5 0 0 0 3 6.5Z" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
      <path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8Z" />
      <path d="M14 3v5h5" />
    </svg>
  );
}

const name = (entry: Entry) => entry.name;
const icon = (entry: Entry) => (entry.children ? <FolderIcon /> : <FileIcon />);
const sizeOf = (entry: Entry) => (entry.children ? `${entry.children.length} items` : null);

const variants = ['default', 'picker'] as const;
const sizes = ['sm', 'md', 'lg'] as const;
const states = ['default', 'selected', 'current', 'disabled'] as const;

function StatesTree({ state }: { state: (typeof states)[number] }) {
  return (
    <Tree
      aria-label={`${state} rows`}
      items={LIBRARY}
      getTextValue={name}
      getIcon={icon}
      defaultExpandedKeys={['travel']}
      selectionMode={state === 'selected' ? 'single' : 'none'}
      defaultSelectedKeys={state === 'selected' ? ['lisbon'] : undefined}
      currentKey={state === 'current' ? 'lisbon' : null}
      disabledKeys={state === 'disabled' ? ['lisbon'] : undefined}
    />
  );
}

const currentMarks: readonly TreeCurrentMark[] = ['tint', 'bold', 'underline', 'dot', 'caret'];
const glyphMarks = ['dot', 'caret'] as const;
// Oslo is new; Lisbon is current and selected, Budget only selected.
const isNewEntry = (entry: Entry) => entry.id === 'oslo';

function MarkedTree({
  label,
  marks,
  size,
}: {
  label: string;
  marks: TreeMarks;
  size?: 'sm' | 'lg';
}) {
  return (
    <Tree
      aria-label={label}
      items={LIBRARY}
      getTextValue={name}
      getIcon={icon}
      defaultExpandedKeys={['travel', 'desserts', 'recipes']}
      selectionMode="multiple"
      defaultSelectedKeys={['lisbon', 'budget']}
      disabledKeys={['archive']}
      currentKey="lisbon"
      isItemNew={isNewEntry}
      marks={marks}
      size={size}
    />
  );
}

function SelectionTree() {
  const [selected, setSelected] = useState('none');
  const [action, setAction] = useState('none');
  const [menu, setMenu] = useState('none');
  return (
    <div data-lab-selection>
      <Tree
        aria-label="Pick a file"
        items={LIBRARY}
        getTextValue={name}
        getIcon={icon}
        defaultExpandedKeys={ALL_FOLDERS}
        selectionMode="single"
        selectionBehavior="replace"
        onSelectionChange={(keys) => setSelected(keys === 'all' ? 'all' : [...keys].join(', '))}
        onAction={(key) => setAction(String(key))}
        renderMeta={sizeOf}
        renderActions={(entry) => (
          <RowMenu
            label={`More for ${entry.name}`}
            onAction={(key) => setMenu(`${key} ${entry.name}`)}
          />
        )}
      />
      <p data-lab-output>
        Selected: {selected} · Opened: {action} · Menu: {menu}
      </p>
    </div>
  );
}

/** An uncontrolled selection kept while the host turns virtualization or filter mode on and off. */
function PresentationTree() {
  const [isVirtual, setVirtual] = useState(false);
  const [isFiltering, setFiltering] = useState(false);
  return (
    <div data-lab-presentation>
      <Button size="sm" onPress={() => setVirtual((on) => !on)}>
        {isVirtual ? 'Stop virtualizing' : 'Virtualize'}
      </Button>
      <Button size="sm" onPress={() => setFiltering((on) => !on)}>
        {isFiltering ? 'Leave filter mode' : 'Enter filter mode'}
      </Button>
      <Tree
        aria-label="Changing presentation"
        items={LIBRARY}
        getTextValue={name}
        getIcon={icon}
        defaultExpandedKeys={ALL_FOLDERS}
        selectionMode="single"
        virtualized={isVirtual}
        filterText={isFiltering ? '' : undefined}
      />
    </div>
  );
}

function LazyTree() {
  const [loaded, setLoaded] = useState<Entry[] | null>(null);
  const [pending, setPending] = useState(false);
  const remote: Entry = { id: 'remote', name: 'Shared drive' };
  if (loaded) remote.children = loaded;
  const items: Entry[] = [remote, file('local', 'Local notes.txt')];
  return (
    <Tree
      aria-label="Drives"
      items={items}
      getTextValue={name}
      getIcon={(entry) => (entry.id === 'local' ? <FileIcon /> : <FolderIcon />)}
      hasChildItems={(entry) => entry.id === 'remote'}
      isItemPending={() => pending}
      onExpandedChange={(keys) => {
        if (keys.has('remote') && !loaded && !pending) {
          setPending(true);
          setTimeout(() => {
            setLoaded([file('plans', 'Plans.pdf'), file('photos', 'Photos.zip')]);
            setPending(false);
          }, 600);
        }
      }}
    />
  );
}

function renameEntry(entries: readonly Entry[], id: string, newName: string): Entry[] {
  return entries.map((entry) => {
    const renamed: Entry = { ...entry };
    if (entry.id === id) renamed.name = newName;
    if (entry.children) renamed.children = renameEntry(entry.children, id, newName);
    return renamed;
  });
}

function RenameTree() {
  const [items, setItems] = useState<Entry[]>(LIBRARY);
  const [renaming, setRenaming] = useState<string | null>(null);
  const renameField = (entry: Entry) => (
    <input
      aria-label={`Rename ${entry.name}`}
      defaultValue={entry.name}
      autoFocus
      onBlur={() => setRenaming(null)}
      onKeyDown={(event) => {
        if (event.key === 'Enter')
          setItems((current) => renameEntry(current, entry.id, event.currentTarget.value));
        if (event.key === 'Enter' || event.key === 'Escape') setRenaming(null);
      }}
    />
  );
  return (
    <div data-lab-rename>
      <Tree
        aria-label="Rename with F2"
        items={items}
        getTextValue={name}
        getChildren={(entry) => entry.children}
        getIcon={icon}
        defaultExpandedKeys={['recipes']}
        renderLabel={(entry) => (entry.id === renaming ? renameField(entry) : entry.name)}
        onItemKeyDown={(entry, event) => {
          if (event.key !== 'F2') return false;
          setRenaming(entry.id);
          return true;
        }}
      />
    </div>
  );
}

/** Folders take files and folders; the top level takes only folders. */
const canMoveInto = (entry: Entry, parent: Entry | null) =>
  parent === null ? Boolean(entry.children) : Boolean(parent.children);

function ReorderTree({ betweenParents }: { betweenParents: boolean }) {
  const [items, setItems] = useState<readonly Entry[]>(LIBRARY);
  const [expanded, setExpanded] = useState<Set<Key>>(new Set(ALL_FOLDERS));
  const [last, setLast] = useState<TreeMove | null>(null);
  const [arranging, setArranging] = useState(true);
  const label = betweenParents ? 'Reorder between folders' : 'Reorder among siblings';
  return (
    <div data-lab-reorder={betweenParents ? 'parents' : 'siblings'}>
      <Button size="sm" isSelected={arranging} onPress={() => setArranging(!arranging)}>
        Arrange
      </Button>
      <Tree
        aria-label={label}
        items={items}
        getTextValue={name}
        getIcon={icon}
        expandedKeys={expanded}
        onExpandedChange={setExpanded}
        disabledKeys={['archive']}
        reorder={
          arranging
            ? {
                canMove: (entry) => entry.id !== 'budget',
                canMoveInto: betweenParents ? canMoveInto : undefined,
                onMove: (move) => {
                  setLast(move);
                  setItems((current) => applyTreeMove(current, move));
                },
              }
            : undefined
        }
      />
      <p data-lab-output>
        Last move: {last ? `${last.keys.join(', ')} ${last.position} ${last.targetKey}` : 'none'}
      </p>
    </div>
  );
}

const libraryRows = getVisibleTreeRows(LIBRARY, { expandedKeys: ALL_FOLDERS });
const showMove = (move: TreeMove | null) =>
  move ? `${move.keys.join(', ')} ${move.position} ${move.targetKey}` : 'null';
const moveCalls = [
  [
    "resolveTreeMove(rows, { keys: ['soup'], targetKey: 'bread', position: 'after' })",
    showMove(
      resolveTreeMove(libraryRows, { keys: ['soup'], targetKey: 'bread', position: 'after' }),
    ),
  ],
  [
    "resolveTreeMove(rows, { keys: ['recipes'], targetKey: 'tart', position: 'inside' })",
    showMove(
      resolveTreeMove(libraryRows, { keys: ['recipes'], targetKey: 'tart', position: 'inside' }),
    ),
  ],
  [
    "resolveTreeMove(rows, { keys: ['soup'], targetKey: 'lisbon', position: 'before' })",
    showMove(
      resolveTreeMove(libraryRows, { keys: ['soup'], targetKey: 'lisbon', position: 'before' }),
    ),
  ],
  [
    "resolveTreeMove(rows, { keys: ['soup'], targetKey: 'lisbon', position: 'before' }, { canMoveInto })",
    showMove(
      resolveTreeMove(
        libraryRows,
        { keys: ['soup'], targetKey: 'lisbon', position: 'before' },
        { canMoveInto },
      ),
    ),
  ],
] as const;

const stateNote = (state: TreeItemState) => (state.isExpanded ? 'open' : null);

const manyFolders: Entry[] = Array.from({ length: 20 }, (_, group) =>
  folder(
    `crate-${group + 1}`,
    `Crate ${group + 1}`,
    Array.from({ length: 99 }, (_, index) =>
      file(`crate-${group + 1}-${index + 1}`, `Apple ${group * 99 + index + 1}.txt`),
    ),
  ),
);

mountLab(
  <>
    <LabSection
      title="Variants and sizes"
      description="Each variant at each row size. Archive.zip is disabled and greyed out in both."
    >
      <StateMatrix
        axes={{ variant: variants, size: sizes }}
        render={({ variant, size }) => (
          <div data-lab-column="240" style={{ width: 240 }}>
            <Tree
              aria-label={`${variant} ${size}`}
              items={LIBRARY}
              getTextValue={name}
              getIcon={icon}
              variant={variant}
              size={size}
              defaultExpandedKeys={['recipes']}
              disabledKeys={['archive']}
            />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Row states"
      description="Lisbon.pdf selected, current or disabled, beside a row in its ordinary state."
    >
      <StateMatrix
        axes={{ state: states }}
        render={({ state }) => (
          <div data-lab-column="220" style={{ width: 220 }}>
            <StatesTree state={state} />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Row marks"
      description="How the current row stands out: a tint, bold or underlined text, a dot or a caret. Lisbon.pdf is current and selected, Budget.xlsx selected, Oslo.pdf new (described as New), Archive.zip disabled."
    >
      <StateMatrix
        axes={{ current: currentMarks }}
        render={({ current }) => (
          <div data-lab-column="240" style={{ width: 240 }}>
            <MarkedTree label={`Current ${current}`} marks={{ current }} />
          </div>
        )}
      />
      <StateMatrix
        axes={{ selected: glyphMarks, new: glyphMarks }}
        caption="Selected and new rows marked by a dot or a caret, beside a current dot"
        render={({ selected, new: fresh }) => (
          <div data-lab-column="240" style={{ width: 240 }}>
            <MarkedTree
              label={`Selected ${selected}, new ${fresh}`}
              marks={{ current: 'dot', selected, new: fresh }}
            />
          </div>
        )}
      />
      <div dir="rtl">
        <StateMatrix
          axes={{ direction: ['rtl'], size: ['sm', 'lg'] }}
          caption="Right to left, at the smallest and largest row sizes"
          render={({ size }) => (
            <div data-lab-column="240" style={{ width: 240 }}>
              <MarkedTree
                label={`Right to left ${size}`}
                marks={{ current: 'caret', selected: 'dot', new: 'caret' }}
                size={size}
              />
            </div>
          )}
        />
      </div>
    </LabSection>
    <LabSection
      title="Status dots and leading controls"
      description="An eye hides a layer and a lock marks a fixed one, at the row's start; dots at the end mark unsaved changes and a failed load, read in the row's description."
    >
      <StatusTree />
    </LabSection>
    <LabSection
      title="New items"
      description="New note adds a row at the top, and New note here in a folder's menu adds one first in that folder, which opens for it. Enter or the check creates the note, Escape or the cross drops it; a name already taken shows an error until you type. The virtualized tree opens and scrolls to Shelf 48."
    >
      <DraftTree />
      <VirtualDraftTree />
    </LabSection>
    <LabSection
      title="Expand glyphs and wrapping"
      description="Chevrons or plus and minus; labels on one line or wrapping in a 200px column."
    >
      <StateMatrix
        axes={{ glyph: ['chevron', 'plus-minus'], wrap: ['nowrap', 'wrap'] }}
        render={({ glyph, wrap }) => (
          <div data-lab-column="200" style={{ width: 200 }}>
            <Tree
              aria-label={`${glyph} ${wrap}`}
              items={LIBRARY}
              getTextValue={name}
              getIcon={icon}
              renderMeta={(entry, state) => stateNote(state) ?? sizeOf(entry)}
              expandGlyph={glyph}
              wrap={wrap === 'wrap'}
              defaultExpandedKeys={['recipes']}
            />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Selection, actions and links"
      description="Click selects, double-click or Enter opens; each row has a trailing menu, which returns focus to its button as it closes. Below, link rows navigate to in-page anchors and the current one is marked."
    >
      <SelectionTree />
      <Tree
        aria-label="Travel links"
        items={[
          file('lisbon-link', 'Lisbon', '#lisbon'),
          file('oslo-link', 'Oslo', '#oslo'),
          file('kyoto-link', 'Kyoto', '#kyoto'),
        ]}
        getTextValue={name}
        getHref={(entry) => entry.href}
        currentKey="oslo-link"
      />
    </LabSection>
    <LabSection
      title="Required selection"
      description="disallowEmptySelection keeps one row selected: selecting Leaf rake again leaves it selected, and other rows add to the selection."
    >
      <RequiredSelectionTree />
    </LabSection>
    <LabSection
      title="Owner labels and keys"
      description="The owner draws labels and sees each key first: F2 on a row swaps its label for a rename field, whose keys stay out of the tree's navigation. Enter keeps the name, Escape drops it."
    >
      <RenameTree />
    </LabSection>
    <LabSection
      title="Persisted expansion"
      description="Expansion is stored through the provider's storage: expand a folder and reload the page."
    >
      <Tree
        aria-label="Persisted folders"
        items={LIBRARY}
        getTextValue={name}
        getIcon={icon}
        persistKey="tree-lab-expansion"
        data-lab-persisted
      />
    </LabSection>
    <LabSection
      title="Loading and empty"
      description="A tree loading its items, an empty tree, and a folder whose children load when it is first expanded."
    >
      <StateMatrix
        axes={{ state: ['loading', 'empty', 'lazy'] }}
        render={({ state }) =>
          state === 'lazy' ? (
            <LazyTree />
          ) : (
            <Tree
              aria-label={`${state} tree`}
              items={[]}
              getTextValue={name}
              loadingState={state === 'loading' ? 'loading' : undefined}
              emptyState="No files yet"
            />
          )
        }
      />
    </LabSection>
    <LabSection
      title="Virtualized"
      description="Two thousand rows in twenty folders: only the rows in view are in the document."
    >
      <div style={{ height: 240 }}>
        <Tree
          aria-label="Many folders"
          items={manyFolders}
          getTextValue={name}
          getIcon={icon}
          defaultExpandedKeys={manyFolders.map((entry) => entry.id)}
          currentKey="crate-1-2"
          isItemNew={(entry) => entry.id === 'crate-1-3'}
          marks={{ current: 'dot', new: 'dot' }}
          virtualized
          data-lab-tree="virtualized"
        />
      </div>
    </LabSection>
    <LabSection
      title="Revealing rows by id"
      description="The tree's handle reveals a row by id, drawn or not, without moving focus, or focuses it; a row under a closed folder, or one the filter hides, reports why."
    >
      <RevealTreeRows />
    </LabSection>
    <LabSection
      title="Item actions and context menus on virtualized rows"
      description="Select a row, then press Enter or double-click to open it. Right-click, hold a touch, or use Shift+F10 or the Context Menu key for that row’s menu. Volume 2 is disabled."
    >
      <RowActionsTree />
    </LabSection>
    <LabSection
      title="Expand all and Collapse all"
      description="Every row’s context menu ends with Expand all and Collapse all, after the owner’s own entries. An entry that would change nothing is disabled; expansionMenu={false} turns them off."
    >
      <ExpansionMenuTree />
    </LabSection>
    <LabSection
      title="Virtualized with taller rows"
      description="rowHeight sets a virtualized tree's row height, 44 pixels here, past the 40 of the lg size; arrows and Page Down move focus through rows mounted as they scroll into view."
    >
      <TallRowsTree />
    </LabSection>
    <LabSection
      title="Virtualizing by itself"
      description="132 rows and no virtualized prop: above 100 rows the tree draws only the rows near the view and follows the page's scroll. Wrap the labels and the long ones take the height they need."
    >
      <AutomaticVirtualizingTree />
    </LabSection>
    <LabSection
      title="A long collection in a panel"
      description="No virtualized prop. The tree scrolls in the panel's height with 100 rows drawn in full and with 400 virtualized. Scroll down, then bring more rows, make the panel narrower, or hide and show it: the row at the top of the view stays there."
    >
      <LongPanelTree />
    </LabSection>
    <LabSection
      title="Under a heading in a panel"
      description="The heading is outside the box the tree fills, so it stays in view while the tree scrolls, with 60 rows drawn in full and with 400 virtualized."
    >
      <HeadedPanelTree />
    </LabSection>
    <LabSection
      title="A long collection in a popover"
      description="200 rows in a popover that takes its width from its content: the tree asks for 240 pixels, with a short title and without one, and scrolls in them."
    >
      <PopoverTree />
    </LabSection>
    <LabSection
      title="Changing presentation"
      description="Select a row, then virtualize or enter filter mode: the tree keeps its selection, and a row focused before a change keeps focus."
    >
      <PresentationTree />
    </LabSection>
    <LabSection
      title="Primitive keys"
      description="Numeric and text ids stay distinct in selection, expansion, actions and reordering. Space key is disabled independently of Dash key."
    >
      <PrimitiveTree />
    </LabSection>
    <LabSection
      title="Modal shortcuts"
      description="Enter activates a row. Control+Enter or Command+Enter applies the enclosing modal without activating the row."
    >
      <ModalTree />
    </LabSection>
    <LabSection
      title="Reordering"
      description="Drag a row, use its drag handle with the keyboard, or press Alt+Arrow keys. Budget.xlsx is fixed and Archive.zip disabled. On the right, rows also move between folders, and folders to the top level. Arrange turns reordering off and on; the rows stay as they are."
    >
      <div data-lab-row style={{ display: 'flex', gap: 32 }}>
        <ReorderTree betweenParents={false} />
        <ReorderTree betweenParents />
      </div>
    </LabSection>
    <LabSection
      title="Reordering several rows"
      description="Lisbon and Porto are selected: drag either to move both, in order. Cities may move to another country."
    >
      <MultipleReorderTree />
    </LabSection>
    <LabSection
      title="Checkbox selection"
      description="Checking a country checks its cities; a country with only some cities checked shows a mixed box. Bergen is disabled and left alone."
    >
      <CheckboxTree />
    </LabSection>
    <LabSection
      title="Filtering"
      description="Matching places open their ancestors. Collapse Europe, switch to another search, then return to os to see Oslo again. New places respect collapses you make under the current search."
    >
      <FilterTree />
    </LabSection>
    <LabSection
      title="Caller's matcher"
      description="filter decides whether a name matches the query: with ra, the default each-term matcher also finds Box grater; Word start finds Leaf rake and Hallway shoe rack only; Whole name needs the full name."
    >
      <CallerFilterTree />
    </LabSection>
    <LabSection
      title="Loading on demand"
      description="Opening a region loads its towns in their given order. South fails the first time: its row shows why, with a retry. East waits until Finish East's loads: open it, remove it and restore it while it waits, and opening it again asks again (the count goes up) instead of waiting on the forgotten load."
    >
      <LoadingTree />
    </LabSection>
    <LabSection
      title="Refreshing branches"
      description="Expand a branch to refresh its list. Select a list and refresh again to keep the selection as its number changes. Closing the branch cancels a pending refresh."
    >
      <RefreshTree />
    </LabSection>
    <LabSection
      title="Replacing a branch during a reload"
      description="Reload the old folder, then remove it to cancel the request. Add the new folder and reload it. It shares the old ID and loads independently."
    >
      <ReplacedBranchTree />
    </LabSection>
    <LabSection
      title="Selecting matches under disabled folders"
      description="The filter shows Budget and its ancestors. Notes was already selected through a one-shot iterator. Focus the tree and press Control+A or Command+A to include Files and Budget. Archive stays disabled and Plan stays unselected."
    >
      <SelectMatchesTree />
    </LabSection>
    <LabSection
      title="Nested filtering and selection"
      description="Twenty-four loaded levels: filter for Level 24 to reveal its ancestors, or select the root to select every descendant."
    >
      <NestedTree />
    </LabSection>
    <LabSection
      title="Renaming in place"
      description="F2 renames the focused country or city; Enter or leaving the field keeps the name, Escape drops it. Continents cannot be renamed. Rows drag by their handles only, and a row with its name field open does not drag at all, so a press in the field selects its text."
    >
      <InPlaceRenameTree />
    </LabSection>
    <LabSection
      title="Locked while renaming"
      description="Press the lock button, then F2 on Review and type: when the row locks, its field closes without renaming and focus stays in the tree. Unlock to rename it again."
    >
      <LockedRenameTree />
      <AsyncRenameTree />
    </LabSection>
    <LabSection
      title="Refreshing and interrupting a rename"
      description="Press F2 on Draft, then F8 to refresh the name. Enter leaves the new name in place. Edit it and press Enter to start a save. Hide the tree, finish the save and show the tree to try F2 again."
    >
      <LiveRenameTree />
    </LabSection>
    <LabSection
      title="Move rules for owners"
      description="An owner checks a move before it applies it, with the same rules the tree uses: no move into a row's own descendants, and none to another parent without canMoveInto."
    >
      <LabHelperCalls calls={moveCalls} />
    </LabSection>
    <LabSection
      title="Category sections"
      description="getSection groups top-level rows under heading rows: Start here has no section and comes first, the two Shared sections share a label but not an id, and Maps is disabled. Headings take no focus or selection; arrows, Home, End and typeahead run across sections, and a filter drops sections it empties."
    >
      <SectionsTree />
    </LabSection>
    <LabSection
      title="Virtualized sections"
      description="Six sections of forty rows each, virtualized: heading rows take the row height and scroll with their rows."
    >
      <VirtualSectionsTree />
    </LabSection>
    <LabSection
      title="Right to left"
      description="An Arabic locale, right to left: rows indent from the right and a collapsed folder's chevron points left, toward the inline end, as ArrowLeft expands it."
    >
      <div dir="rtl" data-lab-demo="rtl">
        <UiProvider locale="ar-EG">
          <Tree
            aria-label="Library"
            items={LIBRARY}
            getTextValue={name}
            getIcon={icon}
            defaultExpandedKeys={['recipes']}
          />
        </UiProvider>
      </div>
    </LabSection>
  </>,
);
