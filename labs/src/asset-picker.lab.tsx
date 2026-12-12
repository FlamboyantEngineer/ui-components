import { Activity, useState } from 'react';
import { AssetPicker, type AssetPickerItem } from '../../src/components/asset-picker/index.js';
import { Button } from '../../src/components/button/button.js';
import { LabSection, mountLab } from './chrome/index.js';
import { LabOutput } from './lab-output.js';

/** A flat swatch as an SVG data address, standing in for a thumbnail. */
function swatch(color: string, width: number, height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${color}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const library: AssetPickerItem[] = [
  {
    id: 'loaf',
    name: 'Round loaf',
    alt: 'A round loaf on a board',
    width: 800,
    height: 600,
    color: '#c8874a',
  },
  {
    id: 'rolls',
    name: 'Bread rolls',
    alt: 'Six rolls in a basket',
    width: 600,
    height: 600,
    color: '#d9a066',
  },
  {
    id: 'wheat',
    name: 'Wheat field',
    alt: 'A wheat field at dusk',
    width: 1200,
    height: 500,
    color: '#e1c16e',
  },
  { id: 'flour', name: 'Flour sack', width: 400, height: 640, color: '#efe7da' },
  {
    id: 'oven',
    name: 'Stone oven',
    alt: 'A stone oven with a fire',
    width: 900,
    height: 600,
    color: '#8a5a44',
  },
  { id: 'jam', name: 'Plum jam', color: '#6b2d5c' },
].map(({ color, ...asset }) => ({
  ...asset,
  thumbnailSrc: swatch(color, 120, 90),
}));

/** Answers after a short wait, as a server would, and stops when the search moves on. */
function searchLibrary(query: string, signal: AbortSignal): Promise<AssetPickerItem[]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const words = query.toLowerCase();
      const results =
        words === 'sliced'
          ? library.map((asset) =>
              asset.id === 'loaf'
                ? { ...asset, name: 'Sliced loaf', alt: 'A sliced loaf on a board', width: 960 }
                : asset,
            )
          : library;
      resolve(results.filter((asset) => asset.name.toLowerCase().includes(words)));
    }, 300);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
}

function failingSearch(): Promise<AssetPickerItem[]> {
  return Promise.reject(new Error('The library is offline.'));
}

function InsertDemo() {
  const [inserted, setInserted] = useState('nothing');
  return (
    <div data-lab-demo="insert" style={{ maxWidth: 520 }}>
      <AssetPicker
        aria-label="Insert an image"
        loadItems={searchLibrary}
        onSelect={(item) => setInserted(item.name)}
        onCancel={() => setInserted('cancelled')}
      />
      <p>
        Inserted: <output data-lab-inserted>{inserted}</output>
      </p>
    </div>
  );
}

function AlignedDemo() {
  const [inserted, setInserted] = useState('nothing');
  return (
    <div data-lab-demo="aligned" style={{ maxWidth: 520 }}>
      <AssetPicker
        aria-label="Insert a centred image"
        loadItems={searchLibrary}
        searchDelay={1000}
        onSelect={(item) => setInserted(item.name)}
      />
      <LabOutput name="aligned">{inserted}</LabOutput>
    </div>
  );
}

function FolderDemo() {
  const [isOpen, setOpen] = useState(true);
  const [folder, setFolder] = useState('Bakery');
  const [inserted, setInserted] = useState('None');
  const name = folder === 'Bakery' ? 'Blue box' : 'Green box';
  const color = folder === 'Bakery' ? '#2671c7' : '#1e805a';
  return (
    <div data-lab-demo="folders" style={{ maxWidth: 520 }}>
      <Button onPress={() => setOpen(!isOpen)}>{isOpen ? 'Hide picker' : 'Show picker'}</Button>{' '}
      <Button onPress={() => setFolder(folder === 'Bakery' ? 'Market' : 'Bakery')}>
        Switch folder
      </Button>
      <Activity mode={isOpen ? 'visible' : 'hidden'}>
        <AssetPicker
          aria-label={folder}
          searchKey={folder}
          loadItems={async (query) =>
            [
              { id: 1, name, thumbnailSrc: swatch(color, 120, 90) },
              { id: 2, name: 'Paper bag', thumbnailSrc: swatch('#b58e64', 120, 90) },
            ].filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))
          }
          onSelect={(item) => setInserted(item.name)}
        />
      </Activity>
      <LabOutput name="folder">
        {folder} · Last inserted {inserted}
      </LabOutput>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Browse, search and select"
      description="The picker browses the library as it opens and searches as you type. Choose Round loaf, then search for sliced to see an updated result for the same image before inserting. Hosts own alternative text, dimensions and alignment."
    >
      <InsertDemo />
    </LabSection>
    <LabSection
      title="Failed search"
      description="An offline search displays and announces its failure. Insert stays disabled."
    >
      <div data-lab-demo="failed" style={{ maxWidth: 520 }}>
        <AssetPicker
          aria-label="Insert from an offline library"
          loadItems={failingSearch}
          onSelect={() => {}}
        />
      </div>
    </LabSection>
    <LabSection
      title="Search delay"
      description="The search waits a full second after the last keystroke."
    >
      <AlignedDemo />
    </LabSection>
    <LabSection
      title="Retained searches and folder changes"
      description="Search for box, hide the picker and show it again. Choose the box and switch folders. The search stays in place and Insert waits for a fresh choice, even though both folders use ID 1."
    >
      <FolderDemo />
    </LabSection>
  </>,
);
