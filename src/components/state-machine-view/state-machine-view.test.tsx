import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { countCommits } from '../../../test/render-counts.js';
import { fr } from '../../core/locales/index.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { StateMachineGraph, type StateMachineState, type StateMachineTransition } from './index.js';

const states: StateMachineState[] = [
  { id: 'placed', label: 'Placed' },
  { id: 'paid', label: 'Paid' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'delivered', label: 'Delivered', isFinal: true },
  { id: 'cancelled', label: 'Cancelled', isFinal: true },
];

const transitions: StateMachineTransition[] = [
  { id: 'pay', from: 'placed', to: 'paid', label: 'pay' },
  { id: 'ship', from: 'paid', to: 'shipped', label: 'ship' },
  { id: 'deliver', from: 'shipped', to: 'delivered', label: 'deliver' },
  { id: 'cancel', from: 'placed', to: 'cancelled', label: 'cancel' },
  { id: 'retry', from: 'shipped', to: 'paid', label: 'return' },
];

function state(name: string) {
  return screen.getByRole('group', { name });
}

function EditableMachine({
  onStatesChange,
  onTransitionAdd,
}: {
  onStatesChange?: (next: StateMachineState[]) => void;
  onTransitionAdd?: (request: { from: string | number; to: string | number }) => void;
}) {
  const [items, setItems] = useState(states);
  const [links, setLinks] = useState(transitions);
  return (
    <StateMachineGraph
      aria-label="Orders"
      states={items}
      transitions={links}
      isEditing
      onStatesChange={(next) => {
        onStatesChange?.(next);
        setItems(next);
      }}
      onTransitionsChange={setLinks}
      onTransitionAdd={onTransitionAdd}
    />
  );
}

const entry = (name: string) =>
  requireDefined(
    screen.getAllByText(name, { selector: '.ui-diagram-canvas__outline-label' })[0]?.closest('li'),
  );

const machine = (current: string, initial = 'placed') => (
  <StateMachineGraph
    states={states}
    transitions={transitions}
    initialKey={initial}
    currentKey={current}
    defaultView="outline"
  />
);

const at = (name: string) => [
  Number.parseFloat(state(name).style.left),
  Number.parseFloat(state(name).style.top),
];

describe('StateMachineGraph', () => {
  it('UIC-STATE-MACHINE-VIEW-1.3 forwards ref to its root', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(
      <StateMachineGraph states={states} transitions={transitions} ref={ref} />,
    );
    expect(ref.current).toBe(container.querySelector('.ui-state-machine-view'));
  });

  it('UIC-STATE-MACHINE-VIEW-1.1 UIC-STATE-MACHINE-VIEW-1.3 draws states and labelled transitions on a diagram canvas', () => {
    const { container } = render(
      <StateMachineGraph
        states={states}
        transitions={transitions}
        className="host"
        id="orders"
        data-testid="orders"
      />,
    );
    const root = screen.getByRole('group', { name: 'State machine' });
    expect(root).toHaveClass('ui-diagram-canvas', 'ui-state-machine-view', 'host');
    expect(root).toHaveAttribute('id', 'orders');
    expect(root).toHaveAttribute('data-testid', 'orders');
    expect(root).toHaveAttribute('data-orientation', 'horizontal');
    expect(root).toHaveAttribute('data-routing', 'bezier');
    expect(container.querySelectorAll('.ui-diagram-canvas__node')).toHaveLength(5);
    expect(container.querySelectorAll('.ui-diagram-canvas__edge')).toHaveLength(5);
    expect(container.querySelector('.ui-diagram-canvas__minimap')).toBeNull();
    expect(within(state('Paid')).getByText('Paid')).toHaveClass(
      'ui-state-machine-view__state-label',
    );
    expect(screen.getByText('return')).toHaveClass('ui-diagram-canvas__edge-label');
    expect(state('Paid').style).toMatchObject({ width: '144px', height: '44px' });
    expectHooksMatchSpec(container, 'STATE-MACHINE-VIEW', {
      slots: ['state', 'state-label', 'initial-marker'],
      callerAttributes: ['data-testid'],
    });
  });

  it('UIC-STATE-MACHINE-VIEW-1.1 draws no state or transition again while they stay the same', async () => {
    const graph = (label: string, currentKey = 'paid') => (
      <StateMachineGraph
        aria-label={label}
        states={states}
        transitions={transitions}
        currentKey={currentKey}
      />
    );
    const { rerender } = render(graph('Orders'));
    const counts = await countCommits(() => rerender(graph('Purchases')));
    expect(screen.getByRole('group', { name: 'Purchases' })).toBeVisible();
    expect(counts.drawn).toHaveProperty('StateMachineGraph', 1);
    expect(Object.keys(counts.drawn).filter((name) => /Node|Edge/.test(name))).toEqual([]);
    rerender(graph('Purchases', 'shipped'));
    expect(state('Shipped').querySelector('.ui-state-machine-view__state')).toHaveAttribute(
      'data-current',
      'true',
    );
  });

  it('UIC-STATE-MACHINE-VIEW-1.1 takes its name from the caller or the provider and opens on the outline', () => {
    const { rerender } = render(
      <StateMachineGraph
        aria-label="Orders"
        states={states}
        transitions={transitions}
        defaultView="outline"
      />,
    );
    expect(screen.getByRole('group', { name: 'Orders' })).toHaveAttribute('data-view', 'outline');
    expect(screen.getByRole('list', { name: 'Outline' })).toHaveTextContent('Paid (pay)');
    rerender(
      <UiProvider messages={{ stateMachine: 'Automate' }}>
        <StateMachineGraph states={states} transitions={transitions} />
      </UiProvider>,
    );
    expect(screen.getByRole('group', { name: 'Automate' })).toBeInTheDocument();
  });

  it('UIC-STATE-MACHINE-VIEW-1.2 marks the initial, final and current states', () => {
    const { container, rerender } = render(
      <StateMachineGraph states={states} transitions={transitions} currentKey="shipped" />,
    );
    const marker = (name: string) =>
      requireDefined(state(name).querySelector('.ui-state-machine-view__state'));
    expect(marker('Placed')).toHaveAttribute('data-initial', 'true');
    expect(
      marker('Placed').querySelector('.ui-state-machine-view__initial-marker'),
    ).toHaveAttribute('aria-hidden', 'true');
    expect(marker('Delivered')).toHaveAttribute('data-final', 'true');
    expect(marker('Shipped')).toHaveAttribute('data-current', 'true');
    expect(marker('Paid')).not.toHaveAttribute('data-current');
    expect(state('Shipped')).toHaveAccessibleDescription(
      'Current state. Leads to Delivered (deliver) and Paid (return). Comes from Paid (ship).',
    );
    expect(state('Placed')).toHaveAccessibleDescription(
      'Initial state. Leads to Paid (pay) and Cancelled (cancel).',
    );
    expect(state('Cancelled')).toHaveAccessibleDescription(
      'Final state. Comes from Placed (cancel).',
    );
    rerender(<StateMachineGraph states={states} transitions={transitions} initialKey="paid" />);
    expect(marker('Paid')).toHaveAttribute('data-initial', 'true');
    expect(container.querySelectorAll('.ui-state-machine-view__initial-marker')).toHaveLength(1);
  });

  it('UIC-STATE-MACHINE-VIEW-1.2 reads the initial, final and current states in the outline', () => {
    const { rerender } = render(machine('paid'));
    expect(entry('Placed')).toHaveAccessibleDescription('Initial state.');
    expect(entry('Paid')).toHaveAccessibleDescription('Current state.');
    expect(entry('Delivered')).toHaveAccessibleDescription('Final state.');
    expect(entry('Shipped')).not.toHaveAttribute('aria-describedby');
    expect(within(entry('Paid')).getByRole('list', { name: 'Leads to' })).toHaveTextContent(
      'Shipped (ship)',
    );
    rerender(machine('delivered', 'delivered'));
    expect(entry('Paid')).not.toHaveAttribute('aria-describedby');
    expect(entry('Delivered')).toHaveAccessibleDescription(
      'Current state. Initial state. Final state.',
    );
    rerender(
      <UiProvider locale="fr-FR" translation={fr}>
        {machine('shipped')}
      </UiProvider>,
    );
    expect(entry('Shipped')).toHaveAccessibleDescription('État actuel.');
    expect(entry('Placed')).toHaveAccessibleDescription('État initial.');
  });

  it('UIC-STATE-MACHINE-VIEW-2.2 lays the states out in layers from the initial state', () => {
    const { rerender } = render(<StateMachineGraph states={states} transitions={transitions} />);
    expect(at('Placed')[0]).toBe(0);
    expect(at('Paid')[0]).toBe(256);
    expect(at('Cancelled')[0]).toBe(256);
    expect(at('Shipped')[0]).toBe(512);
    expect(at('Delivered')[0]).toBe(768);
    rerender(
      <StateMachineGraph states={states} transitions={transitions} orientation="vertical" />,
    );
    expect(screen.getByRole('group', { name: 'State machine' })).toHaveAttribute(
      'data-orientation',
      'vertical',
    );
    expect(at('Paid')[1]).toBe(156);
    expect(at('Delivered')[1]).toBe(468);
    rerender(
      <StateMachineGraph
        states={[{ ...requireDefined(states[0]), x: 500, y: 600 }, ...states.slice(1)]}
        transitions={transitions}
      />,
    );
    expect(at('Placed')).toEqual([500, 600]);
  });

  it('UIC-STATE-MACHINE-VIEW-3.1 is read only by default', async () => {
    const user = userEvent.setup();
    const onStatesChange = vi.fn();
    const { container } = render(
      <StateMachineGraph
        states={states}
        transitions={transitions}
        onStatesChange={onStatesChange}
      />,
    );
    expect(container.querySelector('.ui-diagram-canvas__port')).toBeNull();
    await user.pointer([
      { keys: '[MouseLeft>]', target: state('Paid'), coords: { clientX: 0, clientY: 0 } },
      { coords: { clientX: 50, clientY: 50 } },
      { keys: '[/MouseLeft]' },
    ]);
    expect(onStatesChange).not.toHaveBeenCalled();
    expect(state('Paid')).toHaveAttribute('data-selected', 'true');
  });

  it('UIC-STATE-MACHINE-VIEW-3.2 moves and removes states and adds transitions in edit mode', async () => {
    const onStatesChange = vi.fn<(value: StateMachineState[]) => void>();
    const onTransitionAdd = vi.fn();
    render(<EditableMachine onStatesChange={onStatesChange} onTransitionAdd={onTransitionAdd} />);
    act(() => state('Paid').focus());
    await userEvent.keyboard('{ArrowDown}');
    const moved = requireDefined(onStatesChange.mock.lastCall)[0];
    expect(moved.find((item) => item.id === 'paid')).toMatchObject({
      label: 'Paid',
      x: 260,
      y: 10,
    });
    expect(moved.every((item) => typeof item.x === 'number' && typeof item.y === 'number')).toBe(
      true,
    );
    const port = screen.getByRole('button', { name: 'Cancelled, new transition' });
    expect(port).toHaveAttribute('data-side', 'right');
    act(() => port.focus());
    await userEvent.keyboard('{Enter}');
    act(() => state('Placed').focus());
    await userEvent.keyboard('{Enter}');
    expect(onTransitionAdd).toHaveBeenCalledWith({ from: 'cancelled', to: 'placed' });
    act(() => state('Shipped').focus());
    await userEvent.keyboard('{Delete}');
    expect(
      requireDefined(onStatesChange.mock.lastCall)[0].map((item: StateMachineState) => item.id),
    ).toEqual(['placed', 'paid', 'delivered', 'cancelled']);
    expect(screen.queryByText('ship')).not.toBeInTheDocument();
    expect(screen.getByText('pay')).toBeInTheDocument();
  });

  it('UIC-STATE-MACHINE-VIEW-3.3 keeps a state and a transition that share an id apart', async () => {
    const user = userEvent.setup();
    const onStatesChange = vi.fn<(value: StateMachineState[]) => void>();
    const onTransitionsChange = vi.fn();
    const shared: StateMachineState[] = [
      { id: 'a', label: 'Alpha' },
      { id: 'b', label: 'Blue' },
      { id: 'c', label: 'Gamma' },
    ];
    const links: StateMachineTransition[] = [{ id: 'a', from: 'b', to: 'c', label: 'go' }];
    const { container } = render(
      <StateMachineGraph
        aria-label="Machine"
        states={shared}
        transitions={links}
        isEditing
        onStatesChange={onStatesChange}
        onTransitionsChange={onTransitionsChange}
      />,
    );
    await user.click(state('Alpha'));
    expect(state('Alpha')).toHaveAttribute('data-selected', 'true');
    expect(container.querySelector('.ui-diagram-canvas__edge')).not.toHaveAttribute(
      'data-selected',
    );
    act(() => state('Alpha').focus());
    await user.keyboard('{ArrowDown}');
    const moved = requireDefined(onStatesChange.mock.lastCall)[0];
    expect(moved.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    await user.keyboard('{Delete}');
    expect(
      requireDefined(onStatesChange.mock.lastCall)[0].map((item: StateMachineState) => item.id),
    ).toEqual(['b', 'c']);
    expect(onTransitionsChange).not.toHaveBeenCalled();
    act(() => state('Blue').focus());
    await user.keyboard('{Delete}');
    expect(onTransitionsChange).toHaveBeenLastCalledWith([]);
  });

  it('UIC-STATE-MACHINE-VIEW-3.3 keeps numeric and text ids apart and reports the caller ids', async () => {
    const user = userEvent.setup();
    const onTransitionAdd = vi.fn();
    const onTransitionsChange = vi.fn();
    const typed: StateMachineState[] = [
      { id: 1, label: 'Number one' },
      { id: '1', label: 'Text one' },
      { id: 2, label: 'Two' },
    ];
    const links: StateMachineTransition[] = [
      { id: 1, from: 1, to: 2, label: 'numeric' },
      { id: '1', from: '1', to: 2, label: 'text' },
    ];
    render(
      <StateMachineGraph
        aria-label="Machine"
        states={typed}
        transitions={links}
        isEditing
        defaultView="outline"
        onTransitionAdd={onTransitionAdd}
        onTransitionsChange={onTransitionsChange}
      />,
    );
    await user.click(
      screen.getByRole('button', { name: 'Remove connection from Text one to Two' }),
    );
    expect(onTransitionsChange).toHaveBeenLastCalledWith([links[0]]);
    await user.click(screen.getByRole('radio', { name: 'Diagram' }));
    act(() => screen.getByRole('button', { name: 'Text one, new transition' }).focus());
    await user.keyboard('{Enter}');
    act(() => state('Number one').focus());
    await user.keyboard('{Enter}');
    expect(onTransitionAdd).toHaveBeenCalledWith({ from: '1', to: 1 });
  });
});
