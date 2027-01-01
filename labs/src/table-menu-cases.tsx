// The table's one context menu, drawn for the row it opens on.

import { useState } from 'react';
import type { MenuEntry } from '../../src/components/menu/menu.js';
import { Table, type TableColumn } from '../../src/components/table/index.js';
import { LabOutput } from './lab-output.js';

interface Task {
  id: string;
  title: string;
  owner: string;
}

const columns: TableColumn<Task>[] = [
  { id: 'title', header: 'Task', isRowHeader: true },
  { id: 'owner', header: 'Owner' },
];

const initial: Task[] = [
  { id: 'plan', title: 'Plan the week', owner: 'Ada' },
  { id: 'review', title: 'Review the notes', owner: 'Lin' },
  { id: 'order', title: 'Order supplies', owner: 'Sam' },
];

/** The entries for a task, or the table's own outside the rows. */
function taskEntries(task: Task | null): readonly MenuEntry[] {
  if (!task) return [{ id: 'add', label: 'Add a task' }];
  return [
    { id: 'open', label: `Open “${task.title}”` },
    { id: 'duplicate', label: 'Duplicate' },
    { type: 'separator', id: 'rule' },
    { id: 'delete', label: 'Delete', tone: 'danger' },
  ];
}

/** A table whose context menu opens on a row, the header or the space below the rows. */
export function TableMenuCase() {
  const [tasks, setTasks] = useState(initial);
  const [chosen, setChosen] = useState('nothing');
  return (
    <div data-lab-table-menu style={{ width: 420 }}>
      <Table
        aria-label="Tasks"
        rows={tasks}
        columns={columns}
        selectionMode="multiple"
        menu={taskEntries}
        onMenuAction={(key, task) => {
          setChosen(`${String(key)} ${task?.title ?? 'the table'}`);
          if (key === 'delete' && task) setTasks((all) => all.filter((each) => each !== task));
          if (key === 'add') {
            setTasks((all) => [
              ...all,
              { id: `new-${all.length}`, title: 'New task', owner: 'Ada' },
            ]);
          }
        }}
      />
      <LabOutput name="Chosen">{chosen}</LabOutput>
    </div>
  );
}
