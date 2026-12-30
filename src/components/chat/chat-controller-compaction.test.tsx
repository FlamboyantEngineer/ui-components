import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { push, renderController } from '../../../test/chat-controller-fixtures.js';

describe('useChatController room in the model window', () => {
  it('UIC-CHAT-12.13 keeps the last usage and asks for a compaction at 0.8 of the window', async () => {
    const { result, at } = renderController();
    expect(result.current.contextUsage).toBeUndefined();
    expect(result.current.needsCompaction()).toBe(false);
    act(() => result.current.send({ text: 'Plan the trip' }));
    await push(at(), { type: 'usage', tokens: 150_000, window: 200_000 });
    expect(result.current.contextUsage).toEqual({ tokens: 150_000, window: 200_000 });
    expect(result.current.needsCompaction()).toBe(false);
    await push(at(), { type: 'usage', tokens: 160_000, window: 200_000 });
    expect(result.current.needsCompaction()).toBe(true);
    // The reply is unchanged by usage.
    expect(result.current.messages[1]?.parts).toEqual([]);
  });

  it('UIC-CHAT-12.13 asks at the share compactsAt sets, and never without a window', () => {
    const { result } = renderController({ compactsAt: 0.5 });
    act(() => result.current.setContextUsage({ tokens: 100 }));
    expect(result.current.needsCompaction()).toBe(false);
    act(() => result.current.setContextUsage({ tokens: 100, window: 200 }));
    expect(result.current.needsCompaction()).toBe(true);
    act(() => result.current.setContextUsage({ tokens: 99, window: 200 }));
    expect(result.current.needsCompaction()).toBe(false);
    act(() => result.current.setContextUsage(undefined));
    expect(result.current.contextUsage).toBeUndefined();
  });

  it('UIC-CHAT-12.13 follows a running compaction and takes its tokens once it completes', async () => {
    const { result, at } = renderController();
    act(() => result.current.setContextUsage({ tokens: 190_000, window: 200_000 }));
    act(() => result.current.send({ text: 'Go on' }));
    await push(at(), { type: 'compaction', id: 'c1', status: 'running', tokensBefore: 190_000 });
    expect(result.current.isCompacting).toBe(true);
    expect(result.current.needsCompaction()).toBe(false);
    await push(at(), { type: 'compaction', id: 'c1', status: 'complete', tokensAfter: 30_000 });
    expect(result.current.isCompacting).toBe(false);
    expect(result.current.contextUsage).toEqual({ tokens: 30_000, window: 200_000 });
    expect(result.current.messages[1]?.parts).toEqual([
      {
        type: 'compaction',
        id: 'c1',
        status: 'complete',
        tokensBefore: 190_000,
        tokensAfter: 30_000,
      },
    ]);
  });

  it('UIC-CHAT-12.13 forgets the usage after a compaction without tokens, and on reset', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'Go on' }));
    await push(at(), { type: 'usage', tokens: 190_000, window: 200_000 });
    await push(at(), { type: 'compaction', id: 'c1', status: 'complete' });
    expect(result.current.contextUsage).toBeUndefined();
    await push(at(), { type: 'usage', tokens: 20_000, window: 200_000 });
    expect(result.current.contextUsage).toEqual({ tokens: 20_000, window: 200_000 });
    act(() => result.current.resetConversation());
    expect(result.current.contextUsage).toBeUndefined();
  });
});
