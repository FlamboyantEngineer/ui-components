import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { article, renderChat } from '../../../test/chat-fixtures.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import type { ChatProps } from './chat.js';

// The browser reports macOS before anything detects the platform, which is detected once per page.
Object.defineProperty(navigator, 'platform', { value: 'MacIntel', configurable: true });
installEditorDom();

const box = () => screen.getByRole('textbox', { name: 'Message' });

describe('Chat shortcuts on macOS', () => {
  it('UIC-CHAT-3.7 UIC-CHAT-3.14 sends now with Command Enter and keeps the quote once', async () => {
    const onSendNow = vi.fn();
    const { user, container, onReply, onSend } = renderChat({
      isPending: true,
      onQueueChange: vi.fn(),
      onSendNow,
    });
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: 'Reply' }));
    await user.keyboard('Keep the quote{Meta>}{Enter}{/Meta}');
    expect(onSendNow).toHaveBeenCalledExactlyOnceWith('Keep the quote', [], 'm1');
    expect(onSend).not.toHaveBeenCalled();
    expect(onReply).not.toHaveBeenCalled();
    expect(box()).toHaveTextContent('');
    expect(container.querySelector('.ui-chat__banner')).toBeNull();
  });

  it('UIC-CHAT-3.15 uses Command on macOS and the save mode while editing', async () => {
    const placeholder = vi.fn(
      (hint: Parameters<Exclude<ChatProps['placeholder'], string | undefined>>[0]) => hint.text,
    );
    const { user } = renderChat({ sendsWithModifier: true, placeholder });
    expect(box().querySelector('[data-placeholder]')).toHaveAttribute(
      'data-placeholder',
      'Command Enter to send',
    );
    await user.hover(article('m2'));
    await user.click(within(article('m2')).getByRole('button', { name: 'Edit' }));
    expect(box().querySelector('[data-placeholder]')).toBeNull();
    expect(placeholder).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: 'save',
        shortcut: 'Command Enter',
        text: 'Command Enter to save',
      }),
    );
  });
});
