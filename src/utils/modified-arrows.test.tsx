import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, onTestFinished } from 'vitest';
import { pipeEdges, pipeNodes } from '../../test/diagram-fixtures.js';
import { CascaderField } from '../components/cascader-field/cascader-field.js';
import { DiagramCanvas } from '../components/diagram-canvas/diagram-canvas.js';
import { DockPanel, DockPanelPane } from '../components/dock-panel/dock-panel.js';
import { Outline } from '../components/outline/outline.js';
import { PinInput } from '../components/pin-input/pin-input.js';
import { SegmentedChoice } from '../components/segmented-choice/segmented-choice.js';
import { StateMachineSequence } from '../components/state-machine-view/index.js';
import { TagsInput } from '../components/tags-input/tags-input.js';
import { ToolbarRow } from '../components/toolbar-row/toolbar-row.js';
import { InfoGlyph } from '../core/glyphs.js';

const sides = ['ArrowLeft', 'ArrowRight'];
const bounds = ['Home', 'End'];
const anyModifier = ['Alt', 'Control', 'Meta'];

/** The keys the page took, by whether the browser's own action was prevented. */
function watchPrevented() {
  const prevented: string[] = [];
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented) prevented.push(event.key);
  };
  window.addEventListener('keydown', onKeyDown);
  onTestFinished(() => window.removeEventListener('keydown', onKeyDown));
  return prevented;
}

const button = (name: string) => () => screen.getByRole('button', { name });

interface Place {
  drawn: ReactElement;
  find: () => HTMLElement;
  keys: readonly string[];
  /** The modifiers it leaves to the browser; every one unless given. */
  modifiers?: readonly string[];
}

/** Each place whose arrow keys move focus: what it draws and the element the keys are pressed on. */
const places: Readonly<Record<string, Place>> = {
  'a toolbar': {
    drawn: (
      <ToolbarRow aria-label="Tools">
        <button type="button">Bold</button>
        <button type="button">Italic</button>
        <button type="button">Underline</button>
      </ToolbarRow>
    ),
    find: button('Italic'),
    keys: sides,
  },
  'a segmented choice': {
    drawn: (
      <SegmentedChoice
        aria-label="View"
        options={['list', 'board', 'map'].map((id) => ({ id, label: id }))}
        defaultValue="board"
      />
    ),
    find: () => screen.getByRole('radio', { name: 'board' }),
    keys: sides,
  },
  'an outline': {
    drawn: (
      <Outline
        headings={['Aims', 'Scope', 'Terms'].map((label) => ({ id: label, label, level: 1 }))}
      />
    ),
    find: () => screen.getByRole('link', { name: 'Scope' }),
    keys: ['ArrowUp', 'ArrowDown', ...sides, ...bounds],
  },
  'the launchers of a dock panel': {
    drawn: (
      <DockPanel label="Tools" defaultExpanded={false}>
        {['Alpha', 'Bravo', 'Charlie'].map((label) => (
          <DockPanelPane key={label} id={label} label={label} icon={InfoGlyph}>
            {label}
          </DockPanelPane>
        ))}
      </DockPanel>
    ),
    find: button('Bravo'),
    keys: ['ArrowUp', 'ArrowDown', ...bounds],
  },
  'a state sequence': {
    drawn: (
      <StateMachineSequence
        aria-label="Order"
        states={['Draft', 'Sent', 'Paid'].map((label) => ({ id: label, label }))}
        transitions={[]}
      />
    ),
    find: button('Sent'),
    keys: [...sides, ...bounds],
  },
  'a PIN field': {
    drawn: <PinInput label="Code" length={4} defaultValue="1234" />,
    find: () => screen.getByRole('textbox', { name: 'Character 2 of 4' }),
    keys: [...sides, ...bounds],
  },
  'a tags input': {
    drawn: <TagsInput label="Topics" defaultValue={['maps', 'rivers']} />,
    find: () => screen.getByRole('textbox', { name: 'Topics' }),
    keys: ['ArrowLeft'],
  },
  'a diagram node': {
    drawn: <DiagramCanvas nodes={pipeNodes} edges={pipeEdges} />,
    find: () => screen.getByRole('group', { name: 'Valve' }),
    keys: sides,
    // Alt with an arrow walks the edges (UIC-DIAGRAM-CANVAS-3.4).
    modifiers: ['Control', 'Meta'],
  },
};

const cases = Object.entries(places).flatMap(([place, { modifiers = anyModifier, ...rest }]) =>
  modifiers.map((modifier) => ({ place, modifier, ...rest })),
);

describe('arrow, Home and End chords of the browser', () => {
  it.each(cases)(
    'UIC-PRIMITIVES-3.15 leaves the arrow keys with $modifier in $place to the browser',
    async ({ modifier, drawn, find, keys }) => {
      const user = userEvent.setup();
      const prevented = watchPrevented();
      render(drawn);
      const focused = find();
      act(() => focused.focus());
      for (const key of keys) {
        await user.keyboard(`{${modifier}>}{${key}}{/${modifier}}`);
        expect(focused).toHaveFocus();
      }
      expect(prevented).toEqual([]);
    },
  );
});
