import { Activity, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Tree } from '../../src/components/tree/tree.js';
import { LabOutput } from './lab-output.js';

interface Task {
  id: string;
  name: string;
}

const TASKS: Task[] = [
  { id: 'draft', name: 'Draft' },
  { id: 'review', name: 'Review' },
  { id: 'publish', name: 'Publish' },
];

/** A row locked while its name field is open closes the field unrenamed. */
export function LockedRenameTree() {
  const [items, setItems] = useState(TASKS);
  const [locked, setLocked] = useState<readonly string[]>([]);
  const [last, setLast] = useState('none');
  const lockSoon = () => window.setTimeout(() => setLocked(['review']), 1500);
  return (
    <div data-lab-locked-rename>
      <Button size="sm" onPress={lockSoon}>
        Lock Review in 1.5 seconds
      </Button>
      <Button size="sm" onPress={() => setLocked([])}>
        Unlock
      </Button>
      <Tree
        aria-label="Rename tasks"
        items={items}
        getTextValue={(task) => task.name}
        disabledKeys={locked}
        onRename={(task, name) => {
          setLast(`${task.name} to ${name}`);
          setItems((current) =>
            current.map((entry) => (entry.id === task.id ? { ...entry, name } : entry)),
          );
        }}
      />
      <LabOutput name="Locked">{locked.join(', ') || 'none'}</LabOutput>
      <LabOutput name="Last rename">{last}</LabOutput>
    </div>
  );
}

/** Async inline rename keeps the typed name while the host saves or rejects it. */
export function AsyncRenameTree() {
  const [items, setItems] = useState(TASKS);
  const [attempts, setAttempts] = useState(0);
  return (
    <div data-lab-async-rename>
      <Tree
        aria-label="Async rename tasks"
        items={items}
        getTextValue={(item) => item.name}
        onRename={async (item, name) => {
          setAttempts((count) => count + 1);
          await Promise.resolve();
          if (name.toLowerCase() === 'reserved') throw new Error('Choose another name.');
          setItems((current) =>
            current.map((entry) => (entry.id === item.id ? { ...entry, name } : entry)),
          );
        }}
      />
      <LabOutput name="Rename attempts">{attempts}</LabOutput>
    </div>
  );
}

/** F8 changes a row's name without moving focus out of the editor. */
export function LiveRenameTree() {
  const [name, setName] = useState('Draft');
  const [hidden, setHidden] = useState(false);
  const [save, setSave] = useState<{ name: string; finish: () => void } | null>(null);
  return (
    <div
      data-lab-demo="live-rename"
      onKeyDownCapture={(event) => {
        if (event.key !== 'F8') return;
        event.preventDefault();
        setName((current) => (current === 'Updated' ? 'Draft' : 'Updated'));
      }}
    >
      <Button size="sm" onPress={() => setHidden(!hidden)}>
        {hidden ? 'Show tree' : 'Hide tree'}
      </Button>
      <Button
        size="sm"
        isDisabled={!save}
        onPress={() => {
          if (!save) return;
          setName(save.name);
          save.finish();
          setSave(null);
        }}
      >
        Finish save
      </Button>
      <Activity mode={hidden ? 'hidden' : 'visible'}>
        <Tree
          aria-label="Document name"
          items={[{ id: 'doc', name }]}
          getTextValue={(item) => item.name}
          onRename={(_, next) =>
            new Promise<void>((finish) => {
              setSave({ name: next, finish });
            })
          }
        />
      </Activity>
      <LabOutput name="Saved name">{name}</LabOutput>
      <LabOutput name="Saving">{save?.name ?? 'none'}</LabOutput>
    </div>
  );
}
