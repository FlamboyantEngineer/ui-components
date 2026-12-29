import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { push, renderController } from '../../../test/chat-controller-fixtures.js';
import { assistantPeople, message, renderChat } from '../../../test/chat-fixtures.js';
import { installComposerRow } from '../../../test/composer-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import { HandRaisedGlyph } from '../../core/glyphs.js';
import { MessageComposer } from '../message-composer/message-composer.js';
import {
  type ChatApprovalLevel,
  ChatApprovalPicker,
  type ChatApprovalPickerProps,
} from './chat-approval-picker.js';

installEditorDom();

const levels: ChatApprovalLevel[] = [
  { id: 'ask', label: 'Ask first', description: 'Asks before each change', icon: HandRaisedGlyph },
  { id: 'edits', label: 'Accept edits', description: 'Edits files without asking' },
  {
    id: 'auto',
    label: 'Automatic',
    description: 'Runs every tool without asking',
    autoApproves: true,
  },
  {
    id: 'admin',
    label: 'Administrator',
    description: 'Changes settings',
    isDisabled: true,
    disabledReason: 'Your workspace turned this off',
  },
];

const trigger = () => screen.getByRole('button', { name: /^Approval:/ });

function renderPicker(props: Partial<ChatApprovalPickerProps> = {}) {
  const user = userEvent.setup();
  const onLevelChange = vi.fn();
  const view = render(
    <ChatApprovalPicker levels={levels} onLevelChange={onLevelChange} {...props} />,
  );
  return { ...view, user, onLevelChange };
}

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(trigger());
  return screen.findByRole('menu');
}

describe('ChatApprovalPicker', () => {
  it('UIC-CHAT-44.1 UIC-CHAT-44.2 UIC-CHAT-44.5 shows the level in force on a named trigger', () => {
    const { container } = renderPicker({
      className: 'extra',
      id: 'picker',
      'data-testid': 'probe',
    });
    const root = container.querySelector('.ui-chat-approval-picker');
    expect(root).toBe(trigger());
    expect(root).toHaveClass('ui-button', 'extra');
    expect(root).toHaveAttribute('id', 'picker');
    expect(root).toHaveAttribute('data-testid', 'probe');
    expect(root).toHaveAttribute('data-variant', 'ghost');
    expect(root).toHaveAttribute('data-size', 'sm');
    expect(root).toHaveAttribute('aria-haspopup', 'true');
    expect(root).toHaveAccessibleName('Approval: Ask first');
    expect(container.querySelector('.ui-chat-approval-picker__level')).toHaveTextContent(
      'Ask first',
    );
    expect(root?.querySelector('[data-glyph="hand-raised"]')).not.toBeNull();
    expect(container.querySelector('.ui-button__end-icon')).toBeInTheDocument();
    expectHooksMatchSpec(container, 'CHAT', {
      slots: ['ui-chat-approval-picker__level'],
      callerAttributes: ['data-testid'],
    });
  });

  it('UIC-CHAT-44.2 renames the choice and draws nothing without levels', () => {
    const { unmount } = renderPicker({ label: 'Permissions', defaultLevel: 'edits' });
    expect(screen.getByRole('button', { name: 'Permissions: Accept edits' })).toBeVisible();
    unmount();
    const { container } = render(<ChatApprovalPicker levels={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('UIC-CHAT-45.1 UIC-CHAT-45.2 lists the levels and reports another one once', async () => {
    const { user, onLevelChange } = renderPicker();
    const menu = await openMenu(user);
    const items = within(menu).getAllByRole('menuitemradio');
    const notes = [
      ['Ask first', 'Asks before each change'],
      ['Accept edits', 'Edits files without asking'],
      ['Automatic', 'Runs every tool without asking'],
      ['Administrator', 'Your workspace turned this off'],
    ];
    expect(items).toHaveLength(notes.length);
    notes.forEach(([label, note], index) => {
      expect(items[index]).toHaveTextContent(`${label} ${note}`);
    });
    expect(items[0]).toBeChecked();
    expect(within(menu).getByRole('group', { name: 'Approval' })).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitemradio', { name: /^Ask first/ }));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(onLevelChange).not.toHaveBeenCalled();
    await user.click(within(await openMenu(user)).getByRole('menuitemradio', { name: /^Auto/ }));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(onLevelChange).toHaveBeenCalledExactlyOnceWith('auto');
    expect(trigger()).toHaveAccessibleName('Approval: Automatic');
  });

  it('UIC-CHAT-45.3 keeps an unavailable level reachable but unchosen', async () => {
    const { user, onLevelChange } = renderPicker();
    const menu = await openMenu(user);
    const admin = within(menu).getByRole('menuitemradio', { name: /^Administrator/ });
    expect(admin).toHaveAttribute('aria-disabled', 'true');
    await user.click(admin);
    expect(onLevelChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveAccessibleName('Approval: Ask first');
  });

  it('UIC-CHAT-45.4 keeps a listed level in force, also when unavailable, else the first available', () => {
    const { rerender } = render(<ChatApprovalPicker levels={levels} level="admin" />);
    expect(trigger()).toHaveAccessibleName('Approval: Administrator');
    rerender(<ChatApprovalPicker levels={levels} level="gone" />);
    expect(trigger()).toHaveAccessibleName('Approval: Ask first');
    const off = levels.map((level) => ({ ...level, isDisabled: level.id !== 'edits' }));
    rerender(<ChatApprovalPicker levels={off} level="gone" />);
    expect(trigger()).toHaveAccessibleName('Approval: Accept edits');
  });

  it('UIC-CHAT-44.3 refuses to open while disabled, staying focusable', async () => {
    const { user } = renderPicker({ isDisabled: true });
    expect(trigger()).toHaveAttribute('aria-disabled', 'true');
    expect(trigger()).toHaveAttribute('data-disabled', 'true');
    await user.click(trigger());
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('UIC-CHAT-44.4 keeps its label without the chevron while the composer is compact, and is disabled with it', () => {
    const row = installComposerRow();
    const { container, rerender } = render(
      <MessageComposer startControls={<ChatApprovalPicker levels={levels} />} />,
    );
    row.resize(container, 100, 300);
    expect(trigger()).toHaveAttribute('data-compact', 'true');
    expect(trigger()).toHaveTextContent('Ask first');
    expect(trigger().querySelector('.ui-button__end-icon')).toBeNull();
    rerender(<MessageComposer isDisabled startControls={<ChatApprovalPicker levels={levels} />} />);
    expect(trigger()).toBeDisabled();
  });
});

describe('Chat approval picker', () => {
  const chat = {
    messages: [message('q1', 'sam', { text: 'Tidy the notes' })],
    participants: assistantPeople,
    currentUserId: 'sam',
  };

  it('UIC-CHAT-3.16 draws the picker after the start controls, but not in a standard chat', () => {
    const composer = { onSend: vi.fn(), approvalPicker: { levels } };
    const { rerenderWith } = renderChat({ ...chat, composer });
    expect(trigger()).toBeVisible();
    rerenderWith({ ...chat, composer, preset: 'standard' });
    expect(screen.queryByRole('button', { name: /^Approval:/ })).not.toBeInTheDocument();
  });
});

describe('useChatController approval levels', () => {
  it('UIC-CHAT-12.12 offers the levels, keeps the choice and hands it to each reply', async () => {
    const { result, at, send } = renderController({ approvalLevels: levels });
    expect(result.current.approvalLevel).toBe('ask');
    const picker = result.current.props.composer.approvalPicker;
    expect(picker).toMatchObject({ levels, level: 'ask' });
    act(() => picker?.onLevelChange?.('edits'));
    expect(result.current.approvalLevel).toBe('edits');
    act(() => result.current.setApprovalLevel('missing'));
    expect(result.current.approvalLevel).toBe('edits');
    act(() => result.current.send({ text: 'Tidy the notes' }));
    expect(at().context.approvalLevel).toBe('edits');
    act(() => result.current.setApprovalLevel('ask'));
    expect(at().context.approvalLevel).toBe('edits');
    await push(at(), { type: 'finish' });
    act(() => result.current.setApprovalLevel('auto'));
    act(() => result.current.resetConversation());
    expect(result.current.approvalLevel).toBe('auto');
    act(() => result.current.send({ text: 'Again' }));
    expect(send.mock.calls[1]?.[1].approvalLevel).toBe('auto');
  });

  it('UIC-CHAT-12.12 approves requests as they arrive at a level that approves on its own', async () => {
    const { result, at } = renderController({ approvalLevels: levels });
    act(() => result.current.send({ text: 'Tidy the notes' }));
    const waiting = at().context.waitFor('c1');
    await push(
      at(),
      { type: 'tool-call', id: 'c1', name: 'delete_note' },
      { type: 'approval-request', id: 'c1', await: true },
    );
    expect(result.current.messages[1]?.parts[0]).toMatchObject({ status: 'approval-requested' });
    act(() => result.current.setApprovalLevel('auto'));
    // The request already waiting still waits; the next one is approved without asking.
    expect(result.current.messages[1]?.parts[0]).toMatchObject({ status: 'approval-requested' });
    const auto = at().context.waitFor('c2');
    await push(
      at(),
      { type: 'tool-call', id: 'c2', name: 'rename_note' },
      { type: 'approval-request', id: 'c2', await: true },
    );
    await expect(auto).resolves.toMatchObject({ decision: 'approved', isAutoApproved: true });
    expect(result.current.messages[1]?.parts[1]).toMatchObject({
      status: 'running',
      approval: { isAutoApproved: true },
    });
    void waiting.catch(() => {});
  });

  it('UIC-CHAT-12.12 asks again at an automatic level the host made unavailable', async () => {
    const turnedOff = levels.map((level) =>
      level.id === 'auto' ? { ...level, isDisabled: true } : level,
    );
    const { result, at } = renderController({ approvalLevels: turnedOff, approvalLevel: 'auto' });
    expect(result.current.approvalLevel).toBe('auto');
    act(() => result.current.send({ text: 'Tidy the notes' }));
    const waiting = at().context.waitFor('c1');
    await push(
      at(),
      { type: 'tool-call', id: 'c1', name: 'delete_note' },
      { type: 'approval-request', id: 'c1', await: true },
    );
    expect(result.current.messages[1]?.parts[0]).toMatchObject({ status: 'approval-requested' });
    void waiting.catch(() => {});
  });

  it('UIC-CHAT-12.12 shows no picker without levels', () => {
    const { result } = renderController();
    expect(result.current.props.composer.approvalPicker).toBeUndefined();
    expect(result.current.approvalLevel).toBeUndefined();
  });
});
