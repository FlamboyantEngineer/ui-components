import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Menu, MenuPopover, MenuTrigger } from '../../src/components/menu/menu.js';
import type { Selection } from '../../src/core/props.js';

/** A menu whose IDs remain distinct after the primitive creates DOM references. */
export function MenuKeyCase() {
  const [selected, setSelected] = useState<Selection>(new Set([1]));
  const [action, setAction] = useState('none');
  return (
    <div data-lab-demo="typed-keys">
      <MenuTrigger>
        <Button>Typed choices</Button>
        <MenuPopover>
          <Menu
            aria-label="Typed choices"
            items={[
              { id: 1, label: 'Numeric option' },
              { id: '1', label: 'Text option' },
              { id: 'a b', label: 'Spaced option' },
              { id: 'ab', label: 'Compact option' },
            ]}
            selectionMode="multiple"
            selectedKeys={selected}
            onSelectionChange={setSelected}
            disabledKeys={['a b']}
            onAction={(key) => setAction(`${typeof key}: ${key}`)}
          />
        </MenuPopover>
      </MenuTrigger>
      <p role="status">Action: {action}</p>
    </div>
  );
}

/** An external source keeps its array and replaces the command the reader can use. */
function commandSource() {
  const edit = { id: 'edit', label: 'Edit' };
  const view = { id: 'view', label: 'View' };
  const items = [edit];
  return {
    items,
    replace() {
      items.splice(0, 1, items[0] === edit ? view : edit);
    },
  };
}

export function UpdatedMenuCase() {
  const [source] = useState(commandSource);
  const [action, setAction] = useState('None');
  const [updates, setUpdates] = useState(0);
  return (
    <div
      data-lab-demo="updated-menu"
      onKeyDownCapture={(event) => {
        if (event.key !== 'F8') return;
        event.preventDefault();
        source.replace();
        setUpdates((count) => count + 1);
      }}
    >
      <Menu
        aria-label="Available command"
        items={source.items}
        onAction={(key) => setAction(String(key))}
      />
      <output>
        Updates · {updates} / Last action · {action}
      </output>
    </div>
  );
}
