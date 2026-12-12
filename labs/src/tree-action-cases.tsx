import { useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Tree, type TreeHandle } from '../../src/components/tree/index.js';

interface Entry {
  id: string;
  name: string;
  revision?: number;
  children?: Entry[];
}

const name = (entry: Entry) => entry.name;

const catalog: Entry[] = [
  { id: 'guides', name: 'Guides', children: [{ id: 'intro', name: 'Introduction' }] },
  ...Array.from({ length: 120 }, (_, index) => ({
    id: String(index),
    name: `Volume ${index + 1}`,
  })),
];

export function RowActionsTree() {
  const [action, setAction] = useState('None');
  const [clicked, setClicked] = useState('None');
  return (
    <div data-lab-demo="item-actions">
      <div style={{ height: 180 }}>
        <Tree
          aria-label="Catalog"
          items={catalog}
          getTextValue={name}
          virtualized
          selectionMode="multiple"
          selectionBehavior="replace"
          disabledKeys={['1']}
          onItemActivate={(entry) => setAction(`Opened ${entry.name}`)}
          onItemDoubleClick={(entry) => setClicked(entry.name)}
          itemMenu={(entry) => [
            { id: 'details', label: `Details for ${entry.name}` },
            { id: 'save', label: 'Save for later' },
          ]}
          onItemMenuAction={(key, entry) => setAction(`${key} for ${entry.name}`)}
        />
      </div>
      <p>
        Action <output data-lab-output="action">{action}</output>
      </p>
      <p>
        Double-click <output data-lab-output="double">{clicked}</output>
      </p>
    </div>
  );
}

function branch(id: string, title: string, revision: number): Entry {
  return {
    id,
    name: title,
    revision,
    children: [{ id: `${id}-child`, name: `${title} list ${revision}` }],
  };
}

export function RefreshTree() {
  const handle = useRef<TreeHandle>(null);
  const [items, setItems] = useState([branch('plants', 'Plants', 1), branch('birds', 'Birds', 1)]);
  const [last, setLast] = useState('None');
  return (
    <div data-lab-demo="refresh-branches">
      <Button onPress={() => handle.current?.reloadChildren('plants')}>Refresh Plants</Button>{' '}
      <Button onPress={() => handle.current?.reloadExpanded()}>Refresh open branches</Button>
      <Tree
        aria-label="Observations"
        handleRef={handle}
        items={items}
        getTextValue={name}
        selectionMode="multiple"
        refreshOnExpand
        onLoadChildren={async (entry, { signal, reason }) => {
          setLast(`${entry.name} (${reason})`);
          await new Promise<void>((resolve) => {
            setTimeout(resolve, 450);
          });
          if (signal.aborted) return;
          setItems((list) =>
            list.map((current) =>
              current.id === entry.id
                ? branch(current.id, current.name, (current.revision ?? 0) + 1)
                : current,
            ),
          );
        }}
      />
      <p>
        Latest request <output data-lab-output="request">{last}</output>
      </p>
    </div>
  );
}

/** An external data source that edits one top-level array and reuses a folder id. */
function folderSource() {
  const items = [branch('folder', 'Old folder', 1)];
  return {
    items,
    remove() {
      items.pop();
    },
    restore() {
      items.push(branch('folder', 'New folder', 2));
    },
  };
}

export function ReplacedBranchTree() {
  const handle = useRef<TreeHandle>(null);
  const [source] = useState(folderSource);
  const [removed, setRemoved] = useState(false);
  const [status, setStatus] = useState('Idle');
  return (
    <div data-lab-demo="branch-replacement">
      <Button isDisabled={removed} onPress={() => handle.current?.reloadChildren('folder')}>
        Reload folder
      </Button>
      <Button
        onPress={() => {
          if (removed) source.restore();
          else source.remove();
          setRemoved(!removed);
        }}
      >
        {removed ? 'Add new folder' : 'Remove folder'}
      </Button>
      <Tree
        aria-label="Folder source"
        handleRef={handle}
        items={source.items}
        getTextValue={name}
        onLoadChildren={(item, { signal }) => {
          if (item.revision === 2) {
            setStatus('New folder loaded');
            return;
          }
          setStatus('Old folder loading');
          return new Promise<void>((finish) => {
            signal.addEventListener(
              'abort',
              () => {
                setStatus('Old request cancelled');
                finish();
              },
              { once: true },
            );
          });
        }}
      />
      <output>{status}</output>
    </div>
  );
}

const folders = [
  {
    id: 'files',
    name: 'Files',
    children: [{ id: 'archive', name: 'Archive', children: [{ id: 'budget', name: 'Budget' }] }],
  },
  { id: 'notes', name: 'Notes' },
  { id: 'plan', name: 'Plan' },
];

export function SelectMatchesTree() {
  const [initial] = useState(() => ['notes'].values());
  const [selected, setSelected] = useState<string[]>();
  return (
    <div data-lab-demo="select-matches">
      <Tree
        aria-label="Budget matches"
        items={folders}
        getTextValue={name}
        selectionMode="multiple"
        checkboxSelection
        selectedKeys={selected ?? initial}
        disabledKeys={['archive']}
        filterText="Budget"
        onSelectionChange={(keys) => setSelected(Array.from(keys, String))}
      />
      <output>Selected · {selected?.join(', ') ?? 'notes'}</output>
    </div>
  );
}
