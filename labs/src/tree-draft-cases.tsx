// Cases of the tree lab for the row of a new item (UIC-TREE-10).

import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Tree, type TreeDraft, type TreeDraftAction } from '../../src/components/tree/index.js';
import { DocumentGlyph, FolderGlyph } from '../../src/core/glyphs.js';
import type { Key } from '../../src/core/props.js';

interface Note {
  id: string;
  name: string;
  children?: Note[];
}

const NOTES: Note[] = [
  {
    id: 'garden',
    name: 'Garden',
    children: [
      { id: 'seeds', name: 'Seeds to order' },
      { id: 'beds', name: 'Raised beds', children: [] },
    ],
  },
  { id: 'reading', name: 'Reading', children: [{ id: 'novels', name: 'Novels' }] },
  { id: 'errands', name: 'Errands' },
];

/** Adds a note under `parentId`, or at the top without one. */
function addNote(notes: readonly Note[], parentId: Key | null, note: Note): Note[] {
  if (parentId === null) return [...notes, note];
  return notes.map((entry) => {
    if (entry.id === parentId) return { ...entry, children: [note, ...(entry.children ?? [])] };
    return entry.children ? { ...entry, children: addNote(entry.children, parentId, note) } : entry;
  });
}

/** Whether a name is taken among the notes. */
function isTaken(notes: readonly Note[], name: string): boolean {
  return notes.some(
    (note) => note.name.toLowerCase() === name.toLowerCase() || isTaken(note.children ?? [], name),
  );
}

/** The owner's side of a draft: it creates the note, or refuses a name already taken. */
function useNoteDraft(initial: readonly Note[]) {
  const [notes, setNotes] = useState(initial);
  const [draft, setDraft] = useState<TreeDraft | null>(null);
  const [last, setLast] = useState('None');
  const start = (parentId: Key | null) =>
    setDraft({
      parentId,
      label: 'Note name',
      placeholder: 'Untitled note',
      icon: DocumentGlyph,
      buttons: { create: 'Create note', cancel: 'Cancel new note' },
    });
  const onDraftAction = (action: TreeDraftAction) => {
    if (action.type === 'cancel') {
      setLast('Cancelled');
      setDraft(null);
      return;
    }
    if (isTaken(notes, action.name)) {
      setLast(`Refused ${action.name}`);
      setDraft((current) => current && { ...current, error: `A note named ${action.name} exists` });
      return;
    }
    const parentId = draft?.parentId ?? null;
    setNotes((current) => addNote(current, parentId, { id: action.name, name: action.name }));
    setLast(`Created ${action.name}`);
    setDraft(null);
  };
  return { notes, draft, start, onDraftAction, last };
}

const noteIcon = (note: Note) => (note.children ? FolderGlyph : DocumentGlyph);

/** A note tree: New note at the top, New note here in each folder's menu, Enter or the check. */
export function DraftTree() {
  const { notes, draft, start, onDraftAction, last } = useNoteDraft(NOTES);
  return (
    <div data-lab-demo="draft" data-lab-column="320" style={{ width: 320 }}>
      <Button size="sm" onPress={() => start(null)}>
        New note
      </Button>
      <Tree
        aria-label="Notes"
        items={notes}
        getTextValue={(note) => note.name}
        getIcon={noteIcon}
        draft={draft}
        onDraftAction={onDraftAction}
        itemMenu={(note) => (note.children ? [{ id: 'new', label: 'New note here' }] : [])}
        onItemMenuAction={(_key, note) => start(note.id)}
      />
      <p>
        Last <output data-lab-output="draft">{last}</output>
      </p>
    </div>
  );
}

const SHELVES: Note[] = Array.from({ length: 60 }, (_, index) => ({
  id: `shelf-${index + 1}`,
  name: `Shelf ${index + 1}`,
  children: [{ id: `box-${index + 1}`, name: `Box ${index + 1}` }],
}));

/** A virtualized tree whose draft opens and scrolls to a shelf far down. */
export function VirtualDraftTree() {
  const { notes, draft, start, onDraftAction } = useNoteDraft(SHELVES);
  return (
    <div data-lab-demo="draft-virtual" data-lab-column="320" style={{ width: 320 }}>
      <Button size="sm" onPress={() => start('shelf-48')}>
        New note on Shelf 48
      </Button>
      <div style={{ height: 200 }}>
        <Tree
          aria-label="Shelves"
          items={notes}
          getTextValue={(note) => note.name}
          getIcon={noteIcon}
          virtualized
          draft={draft}
          onDraftAction={onDraftAction}
        />
      </div>
    </div>
  );
}
