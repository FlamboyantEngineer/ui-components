import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assistantPeople, message, renderChat } from '../../../test/chat-fixtures.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import {
  type FrameClock,
  installTranscriptLayout,
  stubFrameClock,
  uninstallTranscriptLayout,
} from '../../../test/transcript-layout-fixtures.js';

installEditorDom();

let clock: FrameClock;

beforeEach(() => {
  installTranscriptLayout({ viewportHeight: 200, messageHeight: 50 });
  clock = stubFrameClock();
});

afterEach(() => {
  uninstallTranscriptLayout();
  vi.unstubAllGlobals();
});

/** Earlier turns between the reader and the assistant. */
const history = Array.from({ length: 6 }, (_, index) =>
  message(`m${index + 1}`, index % 2 === 0 ? 'sam' : 'helper'),
);

describe('Chat reply scrolling', () => {
  it('UIC-CHAT-1.7 glides a message sent to an idle assistant chat, but not a steer while a reply runs', () => {
    const chat = { participants: assistantPeople, onSend: vi.fn() };
    const { rerenderWith } = renderChat({ ...chat, messages: history });
    rerenderWith({ ...chat, messages: [...history, message('ask', 'sam')] });
    expect(clock.isWaiting()).toBe(true);
    clock.finish();
    const reply = message('reply', 'helper', { status: 'streaming' });
    const asked = [...history, message('ask', 'sam'), reply];
    rerenderWith({ ...chat, isPending: true, messages: asked });
    rerenderWith({
      ...chat,
      isPending: true,
      messages: [...asked.slice(0, -1), { ...reply, status: 'cancelled' }, message('steer', 'sam')],
    });
    expect(clock.isWaiting()).toBe(false);
  });
});
