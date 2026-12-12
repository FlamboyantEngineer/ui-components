import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderChat } from '../../../test/chat-fixtures.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';

installEditorDom();

const draft = (id: string) => ({
  conversationId: id,
  attachments: [{ id: 'photo', name: `${id}.png`, mediaType: 'image/png', url: `/${id}.png` }],
});

describe('Chat composer attachments', () => {
  it('UIC-CHAT-3.5 ends the draft viewer on conversation change even when file ids repeat', async () => {
    const { user, rerenderWith } = renderChat(draft('A'));
    await user.click(screen.getByRole('button', { name: 'View A.png' }));
    expect(await screen.findByRole('dialog', { name: 'A.png' })).toBeInTheDocument();
    rerenderWith(draft('B'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const open = screen.getByRole('button', { name: 'View B.png' });
    await user.click(open);
    expect(await screen.findByRole('dialog', { name: 'B.png' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(open).toHaveFocus());
  });

  it.each([
    { conversationId: 'B', sessionKey: 'first' },
    { conversationId: 'A', sessionKey: 'replacement' },
  ])(
    'UIC-CHAT-3.5 does not attach files to a different conversation or reset session $conversationId/$sessionKey',
    async (next) => {
      const onAttach = vi.fn();
      const { container, user, rerenderWith } = renderChat({
        conversationId: 'A',
        sessionKey: 'first',
        onAttach,
      });
      await user.click(screen.getByRole('button', { name: 'Attach files' }));
      const picker = container.querySelector<HTMLInputElement>('input[type="file"]');
      if (!picker) throw new Error('Missing file chooser');
      rerenderWith({ ...next, onAttach });
      await user.upload(picker, new File(['report'], 'draft.txt'));
      expect(onAttach).not.toHaveBeenCalled();
    },
  );
});
