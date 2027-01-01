// A case of the tree lab for status dots at a row's end and controls at its start.

import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Tree } from '../../src/components/tree/index.js';
import { EyeGlyph, EyeSlashGlyph, LockGlyph } from '../../src/core/glyphs.js';
import type { Key } from '../../src/core/props.js';

interface Layer {
  id: string;
  name: string;
  children?: Layer[];
}

const LAYERS: Layer[] = [
  {
    id: 'scene',
    name: 'Scene',
    children: [
      { id: 'background', name: 'Background' },
      { id: 'terrain', name: 'Terrain' },
      { id: 'labels', name: 'Labels' },
    ],
  },
  { id: 'notes', name: 'Notes' },
];

const EDITED = new Set(['terrain', 'notes']);
const FAILED = new Set(['labels']);
const LOCKED = new Set(['background']);

/** A layer list: an eye toggles each layer, a lock marks a fixed one, dots mark edits and faults. */
export function StatusTree() {
  const [hidden, setHidden] = useState<ReadonlySet<Key>>(new Set(['labels']));
  const toggle = (id: Key) =>
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <div data-lab-column="280" style={{ width: 280 }}>
      <Tree
        aria-label="Layers"
        items={LAYERS}
        getTextValue={(layer) => layer.name}
        defaultExpandedKeys={['scene']}
        renderLeadingActions={(layer) => (
          <>
            <Button
              size="sm"
              variant="ghost"
              icon={hidden.has(layer.id) ? EyeSlashGlyph : EyeGlyph}
              label={hidden.has(layer.id) ? `Show ${layer.name}` : `Hide ${layer.name}`}
              onPress={() => toggle(layer.id)}
            />
            {/* A row that is not locked holds the lock's place, so the labels line up. */}
            <span style={LOCKED.has(layer.id) ? undefined : { visibility: 'hidden' }}>
              <Button
                size="sm"
                variant="ghost"
                icon={LockGlyph}
                label={`${layer.name} is locked`}
                isDisabled
              />
            </span>
          </>
        )}
        getStatus={(layer) => {
          if (FAILED.has(layer.id)) return { tone: 'danger', description: 'Failed to load' };
          if (EDITED.has(layer.id)) return { tone: 'warning', description: 'Unsaved changes' };
          return null;
        }}
      />
      <p data-lab-output>Hidden: {[...hidden].join(', ') || 'none'}</p>
    </div>
  );
}
