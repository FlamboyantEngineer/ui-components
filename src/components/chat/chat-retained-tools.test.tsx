import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { RetainedStateContext } from '../../utils/use-retained-state.js';
import { createValueStore } from '../../utils/value-store.js';
import { ChatParts, type ChatToolCallPart } from './chat-parts.js';

function tool(id: string, status: ChatToolCallPart['status']): ChatToolCallPart {
  return { type: 'tool-call', id, name: 'check_items', grouping: 'standalone', status };
}

it('UIC-CHAT-1.5 keeps completed tools off the retained store', () => {
  const store = createValueStore<ReadonlyMap<string, unknown>>(new Map());
  const notify = vi.fn();
  store.subscribe(notify);
  const subscribe = vi.spyOn(store, 'subscribe');
  render(
    <RetainedStateContext value={store}>
      <ChatParts parts={Array.from({ length: 10 }, (_, i) => tool(String(i), 'succeeded'))} />
    </RetainedStateContext>,
  );
  expect(notify).not.toHaveBeenCalled();
  expect(subscribe).not.toHaveBeenCalled();
});

it('UIC-CHAT-42.2 clears a retained denial draft only on settlement', async () => {
  const user = userEvent.setup();
  const store = createValueStore<ReadonlyMap<string, unknown>>(new Map());
  const onDeny = vi.fn();
  const view = (parts: ChatToolCallPart[]) => (
    <RetainedStateContext value={store}>
      <ChatParts parts={parts} onDeny={onDeny} />
    </RetainedStateContext>
  );
  const pending = tool('check', 'approval-requested');
  const { rerender } = render(view([pending]));
  await user.click(screen.getByRole('button', { name: 'Deny' }));
  await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'Cancel');
  rerender(view([]));
  rerender(view([pending]));
  expect(screen.getByRole('textbox', { name: /Reason/ })).toHaveValue('Cancel');
  rerender(view([tool('check', 'denied')]));
  expect(store.get().size).toEqual(0);
  rerender(view([pending]));
  expect(screen.queryByRole('textbox', { name: /Reason/ })).not.toBeInTheDocument();
});
