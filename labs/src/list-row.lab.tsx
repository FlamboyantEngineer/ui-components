import { useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  List,
  type ListHandle,
  ListRow,
  ListRowContent,
  type ListRowProps,
  ListSeparator,
} from '../../src/components/list-row/list-row.js';
import { MetaLine } from '../../src/components/meta-line/meta-line.js';
import {
  CloseGlyph,
  EyeGlyph,
  EyeSlashGlyph,
  InfoGlyph,
  MoreGlyph,
} from '../../src/core/glyphs.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import {
  FieldRowsCase,
  LinksCase,
  LongListCase,
  ReorderCase,
  SectionsCase,
  SelectionCase,
  selections,
} from './list-view-cases.js';
import { ListViewDataCases } from './list-view-data-cases.js';
import { LongPanelList, PopoverList } from './long-collection-cases.js';

const kinds = ['link', 'action', 'static'] as const;
const states = ['default', 'current', 'disabled', 'danger'] as const;
const contents = ['title', 'meta', 'icon', 'leading', 'trailing'] as const;
const sizes = ['xs', 'sm', 'md'] as const;

/** A neutral two-tone landscape, wider than tall, so the image media shows its square crop. */
const thumbnail = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40"><rect width="64" height="40" fill="#8fb8a8"/><circle cx="46" cy="12" r="6" fill="#f2d27a"/><path d="M0 40 22 16l14 14 8-6 20 16z" fill="#4f7d6b"/></svg>',
)}`;

function kindProps(kind: (typeof kinds)[number], id: string): Partial<ListRowProps> {
  if (kind === 'link') return { href: `#${id}` };
  if (kind === 'action') return { onPress: () => {} };
  return {};
}

function Avatar({ initials }: { initials: string }) {
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="currentColor" opacity="0.15" />
      <text x="16" y="21" textAnchor="middle" fontSize="13" fill="currentColor">
        {initials}
      </text>
    </svg>
  );
}

const CITIES = [
  { id: 'lisbon', title: 'Lisbon', meta: ['Portugal', '545,000 people'] },
  { id: 'oslo', title: 'Oslo', meta: ['Norway', '709,000 people'] },
  { id: 'quito', title: 'Quito', meta: ['Ecuador', '2.8 million people'], disabled: true },
  { id: 'kyoto', title: 'Kyoto', meta: ['Japan', '1.5 million people'] },
  { id: 'accra', title: 'Accra', meta: ['Ghana', '2.5 million people'] },
];

function SearchResults() {
  const handle = useRef<ListHandle>(null);
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState('nothing yet');
  return (
    <div data-lab-search>
      <label>
        Filter cities{' '}
        <input
          ref={input}
          type="search"
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              handle.current?.focusFirst();
            }
          }}
        />
      </label>
      <List
        aria-label="Cities"
        divided
        handleRef={handle}
        onNavigatePastStart={() => input.current?.focus()}
      >
        {CITIES.map((city) => (
          <ListRow
            key={city.id}
            data-city={city.id}
            title={city.title}
            meta={<MetaLine items={city.meta} />}
            icon={InfoGlyph}
            isDisabled={city.disabled}
            onPress={() => setOpened(city.title)}
            trailing={<Button icon={MoreGlyph} label={`More about ${city.title}`} size="sm" />}
          />
        ))}
      </List>
      <p data-lab-output>Opened: {opened}</p>
    </div>
  );
}

function RemovableRows() {
  const [names, setNames] = useState(['Apple', 'Banana', 'Cherry', 'Damson', 'Elderberry']);
  return (
    <List aria-label="Fruit basket" data-lab-removable>
      {names.map((name) => (
        <ListRow
          key={name}
          data-fruit={name}
          title={name}
          onPress={() => {}}
          trailing={
            <Button
              icon={CloseGlyph}
              size="sm"
              label={`Remove ${name}`}
              onPress={() => setNames((current) => current.filter((entry) => entry !== name))}
            />
          }
        />
      ))}
    </List>
  );
}

function LayerRows() {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set(['Carrots']));
  const [opened, setOpened] = useState('nothing yet');
  const variants = ['default', 'outline', 'muted'] as const;
  return (
    <div data-lab-leading>
      <List aria-label="Crops on the map">
        {['Beans', 'Carrots', 'Peas'].map((name, index) => {
          const shown = !hidden.has(name);
          return (
            <ListRow
              key={name}
              data-crop={name}
              title={name}
              meta={shown ? 'Shown on the map' : 'Hidden'}
              variant={variants[index]}
              size="sm"
              onPress={() => setOpened(name)}
              leadingControls={
                <Button
                  icon={shown ? EyeGlyph : EyeSlashGlyph}
                  label={`Show ${name}`}
                  size="sm"
                  isSelected={shown}
                  onChange={(next) =>
                    setHidden((current) => {
                      const rest = new Set(current);
                      if (next) rest.delete(name);
                      else rest.add(name);
                      return rest;
                    })
                  }
                />
              }
              trailing={<Button icon={MoreGlyph} label={`More about ${name}`} size="sm" />}
            />
          );
        })}
      </List>
      <p data-lab-output>Opened: {opened}</p>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Kinds and states"
      description="A link, an action button and a read-only row in each state."
    >
      <StateMatrix
        axes={{ kind: kinds, state: states }}
        render={({ kind, state }) => (
          <div data-lab-column="260" style={{ width: 260 }}>
            <List aria-label={`${kind} ${state}`}>
              <ListRow
                {...kindProps(kind, `${kind}-${state}`)}
                title="Report.pdf"
                meta="Updated yesterday"
                icon={InfoGlyph}
                isCurrent={state === 'current'}
                isDisabled={state === 'disabled'}
                tone={state === 'danger' ? 'danger' : 'neutral'}
              />
            </List>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Variants and sizes"
      description="Plain, bordered and muted rows at each size, with a trailing control."
    >
      <StateMatrix
        axes={{ variant: ['default', 'outline', 'muted'], size: ['xs', 'sm', 'md'] }}
        render={({ variant, size }) => (
          <div data-lab-column="260" style={{ width: 260 }}>
            <List aria-label={`${variant} ${size}`}>
              <ListRow
                href={`#${variant}-${size}`}
                title="Report.pdf"
                meta="Updated yesterday"
                icon={InfoGlyph}
                variant={variant}
                size={size}
                trailing={<Button icon={MoreGlyph} label={`More, ${variant} ${size}`} size="sm" />}
              />
            </List>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Content"
      description="Title only, title and meta, an icon through Label, decorative leading media, and trailing controls beside the primary control."
    >
      <StateMatrix
        axes={{ content: contents, kind: kinds }}
        render={({ content, kind }) => (
          <div data-lab-column="260" style={{ width: 260 }}>
            <List aria-label={`${content} ${kind}`}>
              <ListRow
                {...kindProps(kind, `${content}-${kind}`)}
                title="Ada Lovelace"
                meta={content === 'title' ? undefined : 'Mathematician · London'}
                icon={content === 'icon' ? InfoGlyph : undefined}
                leading={content === 'leading' ? <Avatar initials="AL" /> : undefined}
                trailing={
                  content === 'trailing' ? (
                    <Button icon={MoreGlyph} label="More about Ada Lovelace" size="sm" />
                  ) : undefined
                }
              />
            </List>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Parts and media kinds"
      description="Header and footer lines around the row, a separator between rows, and icon and image leading media at each size."
    >
      <StateMatrix
        axes={{ size: sizes }}
        render={({ size }) => (
          <div data-lab-column="320" style={{ width: 320 }}>
            <List aria-label={`Parts ${size}`}>
              <ListRow
                size={size}
                href={`#parts-${size}`}
                header="Shared folder"
                title="Quarterly notes"
                meta="Edited today"
                footer="2 comments"
                leading={<InfoGlyph />}
                leadingVariant="icon"
              />
              <ListSeparator />
              <ListRow
                size={size}
                onPress={() => {}}
                title="Garden photo"
                meta="Uploaded yesterday"
                leading={<img alt="" src={thumbnail} />}
                leadingVariant="image"
              />
            </List>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Keyboard navigation"
      description="One tab stop: arrows, Home and End move between rows and skip the disabled one. ArrowDown in the field enters the list; ArrowUp on the first row returns to it. Tab reaches each row's trailing button; the disabled row's button leaves the tab stop on the last enabled row."
    >
      <SearchResults />
    </LabSection>
    <LabSection
      title="Focus recovery"
      description="Remove the focused row with its trailing button: focus moves to the nearest remaining row. If the window loses focus before removal completes, focus stays outside the list; focus a row again to resume recovery."
    >
      <RemovableRows />
    </LabSection>
    <LabSection
      title="Leading controls"
      description="A show switch before each name, in a plain, a bordered and a muted row. Tab goes from the switch to its row; the rows keep one tab stop between them."
    >
      <LayerRows />
    </LabSection>
    <LabSection
      title="Narrow rows"
      description="In a 240px column the title and meta ellipsize on one line each and trailing content moves below the text; leading controls stay beside it."
    >
      <div data-lab-narrow style={{ width: 240 }}>
        <List aria-label="Narrow list" divided>
          <ListRow
            href="#narrow"
            title="Quarterly planning notes for the garden committee"
            meta={<MetaLine items={['Shared folder', 'Edited by Grace Hopper', '3 days ago']} />}
            icon={InfoGlyph}
            trailing={<span data-lab-badge>New</span>}
          />
          <ListRow
            title="Short title"
            meta="Short meta"
            leadingControls={<Button icon={EyeGlyph} label="Show Short title" size="sm" />}
            trailing={<span>New</span>}
          />
        </List>
      </div>
    </LabSection>
    <LabSection title="Pending" description="A list whose rows are being updated.">
      <List aria-label="Updating list" loadingState="loading">
        <ListRow title="Photos.zip" meta="Uploading" />
        <ListRow title="Notes.txt" meta="Waiting" />
      </List>
    </LabSection>
    <LabSection
      title="List view selection"
      description="A List View in each selection mode: checkboxes while it selects with toggles, a press replaces the selection in replace mode. Damson is disabled; typing a letter moves to the matching row. Each row's menu returns focus to its button as it closes. Initial selection and disabled keys are generators that survive selection updates."
    >
      <StateMatrix
        axes={{ selection: selections }}
        render={({ selection }) => (
          <div data-lab-column="300" style={{ width: 300 }}>
            <SelectionCase selection={selection} />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="List view links"
      description="Link rows rendered through a host component: a press or Enter follows the row's address. Archive is disabled through the list's disabled keys."
    >
      <div style={{ width: 300 }}>
        <LinksCase />
      </div>
    </LabSection>
    <LabSection
      title="List view sections"
      description="Sections under header rows; the headers stay in view while their rows scroll."
    >
      <div style={{ width: 300 }}>
        <SectionsCase />
      </div>
    </LabSection>
    <LabSection
      title="List view reordering"
      description="Select rows with the leading checkboxes. Drag a row, or press Enter on its leading drag handle and use the arrow keys, to reorder. Controls stay beside the text. Arrange turns reordering off and on; the selection stays."
    >
      <div style={{ width: 300 }}>
        <ReorderCase />
      </div>
    </LabSection>
    <LabSection
      title="Long list view"
      description="Show the list: only the rows in view render, and the next page loads as the end of the list scrolls into view."
    >
      <div style={{ width: 300 }}>
        <LongListCase />
      </div>
    </LabSection>
    <LabSection
      title="A long collection in a panel"
      description="No virtualized prop. Scroll down, then bring more rows, make the panel narrower, or hide and show it: the row at the top of the view stays there."
    >
      <LongPanelList />
    </LabSection>
    <LabSection
      title="A long collection in a popover"
      description="200 rows in a popover that takes its width from its content: the list asks for 240 pixels, with a short title and without one, and scrolls in them."
    >
      <PopoverList />
    </LabSection>
    <LabSection
      title="Fields in rows"
      description="A text field and a number field in the rows keep their keys: the arrow keys, Home, End and typed letters move the caret or step the value, and only Tab and Escape leave for the list. The rows drag by their handles only, so a press in a field selects its text."
    >
      <div style={{ width: 420 }}>
        <FieldRowsCase />
      </div>
    </LabSection>
    <LabSection
      title="Row content in a host row"
      description="ListRowContent draws the title, meta and icon of a row inside an element the host owns, such as a grid cell or a menu item."
    >
      <div role="group" aria-label="Host row" data-lab-host-row style={{ width: 280 }}>
        <ListRowContent title="Quarterly notes" meta="Edited today" icon={InfoGlyph} />
      </div>
    </LabSection>
    <ListViewDataCases />
  </>,
);
