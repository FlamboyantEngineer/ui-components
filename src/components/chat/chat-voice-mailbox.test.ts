import { describe, expect, it } from 'vitest';
import { addPartial, createVoiceMailbox, mostPartial, mostWaiting } from './chat-voice-mailbox.js';

describe('Voice mailbox', () => {
  it('UIC-CHAT-VOICE-2.2 keeps the newest state and joins the pieces of a turn in order', () => {
    const mailbox = createVoiceMailbox(1);
    mailbox.takeIn({ type: 'level', input: 0.1, output: 0 });
    mailbox.takeIn({ type: 'turn-delta', turn: 'a', role: 'user', text: 'Hel' });
    mailbox.takeIn({ type: 'state', state: 'live' });
    mailbox.takeIn({ type: 'turn-delta', turn: 'a', role: 'user', text: 'lo' });
    mailbox.takeIn({ type: 'level', input: 0.7, output: 0.2 });
    expect(mailbox.take()).toEqual([
      { type: 'turn-delta', turn: 'a', role: 'user', text: 'Hello' },
      { type: 'state', state: 'live' },
      { type: 'level', input: 0.7, output: 0.2 },
    ]);
    expect(mailbox.take()).toEqual([]);
  });

  it('UIC-CHAT-12.15 lets a final turn stand and a dropped one be said again', () => {
    const mailbox = createVoiceMailbox(1);
    mailbox.takeIn({ type: 'turn-final', turn: 'a', role: 'user', text: 'Done' });
    mailbox.takeIn({ type: 'turn-delta', turn: 'a', role: 'user', text: ' late' });
    mailbox.takeIn({ type: 'turn-dropped', turn: 'b' });
    mailbox.takeIn({ type: 'turn-delta', turn: 'b', role: 'assistant', text: 'Again' });
    expect(mailbox.take()).toEqual([
      { type: 'turn-final', turn: 'a', role: 'user', text: 'Done' },
      { type: 'turn-text', turn: 'b', role: 'assistant', text: 'Again' },
    ]);
  });

  it('UIC-CHAT-12.15 closes with an ending event and caps the turns that wait', () => {
    const full = createVoiceMailbox(1);
    for (let index = 0; index < mostWaiting; index += 1)
      expect(full.takeIn({ type: 'progress', task: `t${index}`, text: 'Working' })).toBe(true);
    expect(full.takeIn({ type: 'progress', task: 'one more', text: 'Working' })).toBe(false);
    expect(full.takeIn({ type: 'progress', task: 't0' })).toBe(true);
    const ending = createVoiceMailbox(2);
    expect(ending.takeIn({ type: 'error', message: 'Gone', isFatal: true })).toBe(true);
    expect(ending.isClosed).toBe(true);
    expect(ending.takeIn({ type: 'state', state: 'live' })).toBe(false);
    expect(ending.take()).toEqual([{ type: 'error', message: 'Gone', isFatal: true }]);
  });

  it('UIC-CHAT-12.15 keeps whole characters when a long turn lets its start go', () => {
    const long = addPartial('a'.repeat(mostPartial - 1), '😀😀');
    expect(long.length).toBeLessThanOrEqual(mostPartial);
    expect(long.endsWith('😀😀')).toBe(true);
    const first = long.codePointAt(0) ?? 0;
    expect(first < 0xdc_00 || first > 0xdf_ff).toBe(true);
    expect(addPartial('Hi', ' there')).toBe('Hi there');
  });
});
