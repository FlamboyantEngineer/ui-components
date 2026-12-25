import { describe, expect, it, vi } from 'vitest';
import { box, pressAction, renderChat, type TestChatProps } from '../../../test/chat-fixtures.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';

// The browser reports macOS before anything detects the platform, which is detected once per page.
Object.defineProperty(navigator, 'platform', { value: 'MacIntel', configurable: true });
installEditorDom();

describe('Chat shortcuts on macOS', () => {
  it('UIC-CHAT-3.7 UIC-CHAT-3.14 sends now with Command Enter and keeps the quote once', async () => {
    const onSendNow = vi.fn();
    const { user, container, onSend } = renderChat({
      isPending: true,
      onQueueChange: vi.fn(),
      onSendNow,
    });
    await pressAction(user, 'm1', 'Reply');
    await user.keyboard('Keep the quote{Meta>}{Enter}{/Meta}');
    expect(onSendNow).toHaveBeenCalledExactlyOnceWith({
      text: 'Keep the quote',
      tokens: [],
      replyTo: 'm1',
    });
    expect(onSend).not.toHaveBeenCalled();
    expect(box()).toHaveTextContent('');
    expect(container.querySelector('.ui-chat__banner')).toBeNull();
  });

  it('UIC-CHAT-3.15 uses Command on macOS and the save mode while editing', async () => {
    const placeholder = vi.fn(
      (hint: Parameters<Exclude<TestChatProps['placeholder'], string | undefined>>[0]) => hint.text,
    );
    const { user } = renderChat({ sendsWithModifier: true, placeholder });
    expect(box().querySelector('[data-placeholder]')).toHaveAttribute(
      'data-placeholder',
      'Command Enter to send',
    );
    await pressAction(user, 'm2', 'Edit');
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
