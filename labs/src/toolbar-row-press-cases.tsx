import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { ToolbarRow } from '../../src/components/toolbar-row/index.js';
import {
  CopyGlyph,
  DeleteGlyph,
  EditGlyph,
  MinusGlyph,
  PlusGlyph,
  RedoGlyph,
  RefreshGlyph,
  SaveGlyph,
  UndoGlyph,
} from '../../src/core/glyphs.js';

const actions = [
  { label: 'Undo', icon: UndoGlyph },
  { label: 'Redo', icon: RedoGlyph },
  { label: 'Copy', icon: CopyGlyph },
  { label: 'Edit', icon: EditGlyph },
  { label: 'Delete', icon: DeleteGlyph },
  { label: 'Refresh', icon: RefreshGlyph },
  { label: 'Add', icon: PlusGlyph },
  { label: 'Remove', icon: MinusGlyph },
  { label: 'Duplicate', icon: CopyGlyph },
  { label: 'Save', icon: SaveGlyph },
];

/** Icon actions in a narrow scrolling row with a field before it, reporting the last one pressed. */
export function ToolbarPresses() {
  const [lastAction, setLastAction] = useState('None');
  return (
    <div style={{ width: 180 }}>
      <TextField label="Note" />
      <ToolbarRow
        aria-label="Scrollable actions"
        overflow="scroll"
        showEdgeFades
        showScrollButtons={false}
        justify="start"
        space="xs"
      >
        {actions.map(({ label, icon }) => (
          <Button
            key={label}
            label={label}
            icon={icon}
            size="sm"
            onPress={() => setLastAction(label)}
          />
        ))}
      </ToolbarRow>
      <output aria-label="Last toolbar action">{lastAction}</output>
    </div>
  );
}
