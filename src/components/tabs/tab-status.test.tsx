import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { Tabs, TabsList, TabsTrigger } from './tabs.js';

const tab = (name: string) => screen.getByRole('tab', { name });

/** Whether the last mouse press reaching the document was taken from the browser. */
let pressTaken = false;
const notePress = (event: MouseEvent) => {
  pressTaken = event.defaultPrevented;
};
document.addEventListener('mousedown', notePress);
afterEach(() => {
  pressTaken = false;
});

/** Presses and releases a mouse button on a tab, as a reader does. */
async function pressButton(target: HTMLElement, button: 'MouseMiddle' | 'MouseRight') {
  await userEvent.setup().pointer({ keys: `[${button}]`, target });
}

describe('Tab status dots and middle clicks', () => {
  it('UIC-TABS-1.9 draws a status dot before the label and reads it in the description', () => {
    const { container } = render(
      <Tabs>
        <TabsList aria-label="Files">
          <TabsTrigger
            id="notes"
            status={{ tone: 'warning', description: 'Unsaved changes' }}
            count={3}
          >
            Notes
          </TabsTrigger>
          <TabsTrigger id="plan">Plan</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const notes = tab('Notes 3');
    const dot = notes.querySelector('.ui-tabs__status');
    expect(dot).toHaveClass('ui-status-dot');
    expect(dot).toHaveAttribute('data-tone', 'warning');
    expect(dot).toHaveAttribute('aria-hidden', 'true');
    expect(
      notes.querySelector('.ui-tabs__status + .ui-tabs__label, .ui-tabs__status ~ .ui-tabs__label'),
    ).not.toBeNull();
    expect(notes).toHaveAccessibleDescription('Unsaved changes 3 items');
    expect(tab('Plan').querySelector('.ui-tabs__status')).toBeNull();
    expect(tab('Plan')).not.toHaveAttribute('aria-describedby');
    expectHooksMatchSpec(container, 'TABS', {
      slots: ['list', 'tab', 'indicator', 'status', 'label', 'count'],
    });
  });

  it('UIC-TABS-2.10 closes a removable tab with a middle click, without selecting it', async () => {
    const onRemove = vi.fn();
    render(
      <Tabs>
        <TabsList aria-label="Files" onRemove={onRemove}>
          <TabsTrigger id="notes">Notes</TabsTrigger>
          <TabsTrigger id="plan">Plan</TabsTrigger>
          <TabsTrigger id="home" isPinned>
            Home
          </TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    await pressButton(tab('Plan'), 'MouseMiddle');
    expect(pressTaken).toBe(true);
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith('plan');
    expect(tab('Notes')).toHaveAttribute('aria-selected', 'true');
    // A secondary button and a pinned tab close nothing.
    await pressButton(tab('Notes'), 'MouseRight');
    await pressButton(tab('Home'), 'MouseMiddle');
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('UIC-TABS-2.10 leaves the middle click of a tab that cannot close to the browser', async () => {
    render(
      <Tabs>
        <TabsList aria-label="Files">
          <TabsTrigger id="notes">Notes</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    await pressButton(tab('Notes'), 'MouseMiddle');
    expect(pressTaken).toBe(false);
    expect(tab('Notes')).toBeInTheDocument();
  });
});
