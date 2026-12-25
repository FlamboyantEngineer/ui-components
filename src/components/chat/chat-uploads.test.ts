import { act, renderHook } from '@testing-library/react';
import { Activity, createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  createTestSend,
  renderController,
  settle,
} from '../../../test/chat-controller-fixtures.js';
import {
  type ChatUploadContext,
  type ChatUploadResult,
  useChatController,
} from './chat-controller.js';

/** An `upload` whose calls the test settles one by one. */
function createTestUpload() {
  const calls: Array<{
    file: File;
    context: ChatUploadContext;
    resolve: (data: ChatUploadResult) => void;
    reject: (cause: unknown) => void;
  }> = [];
  const upload = vi.fn(
    (file: File, context: ChatUploadContext) =>
      new Promise<ChatUploadResult>((resolve, reject) => {
        calls.push({ file, context, resolve, reject });
      }),
  );
  return { upload, calls };
}

const photo = () => new File(['pixels'], 'soup.png', { type: 'image/png' });
const notes = () => new File(['text'], 'notes.txt', { type: 'text/plain' });

describe('useChatController attachments', () => {
  it('UIC-CHAT-14.1 UIC-CHAT-15.3 stops a batch when the host resets during its first upload', () => {
    const { calls, upload } = createTestUpload();
    const { result } = renderController({
      upload(file, context) {
        const pending = upload(file, context);
        result.current.resetConversation();
        return pending;
      },
    });
    act(() => result.current.props.composer.onAttach?.([photo(), notes()]));
    expect(upload).toHaveBeenCalledOnce();
    expect(calls[0]?.context.signal.aborted).toBe(true);
    expect(result.current.props.composer.attachments).toEqual([]);
  });

  it('UIC-CHAT-14.1 UIC-CHAT-14.2 preserves the remote file id and local identity across reorder, edit and send', async () => {
    expectTypeOf<{ url: string; id: string }>().not.toMatchTypeOf<ChatUploadResult>();
    expectTypeOf<{ url: string; status: 'error' }>().not.toMatchTypeOf<ChatUploadResult>();
    const { upload, calls } = createTestUpload();
    const { result, at } = renderController({ upload });
    act(() => result.current.send({ text: 'Start' }));
    act(() => result.current.send({ text: 'Later' }));
    act(() => result.current.props.composer.onAttach?.([photo()]));
    const id = result.current.props.composer.attachments[0]?.id;
    const metadata = { remoteId: 'stored-photo', url: '/photo.png' };
    calls[0]?.resolve(metadata);
    await settle();
    act(() => result.current.send({ text: 'Photo' }));
    const [later, photoEntry] = result.current.queue;
    if (!later || !photoEntry) throw new Error('Expected both queued messages');
    const files = photoEntry.attachments;
    if (!files) throw new Error('Expected a queued attachment');
    expect(files).toEqual([expect.objectContaining({ id, ...metadata })]);
    const { onQueueChange } = result.current.props.composer;
    act(() =>
      onQueueChange([photoEntry, later], { type: 'reorder', ids: [photoEntry.id, later.id] }),
    );
    const edited = { ...photoEntry, text: 'Soup', tokens: [], attachments: files };
    act(() => onQueueChange([edited, later], { type: 'edit', ...edited }));
    at().push({ type: 'finish' });
    await settle();
    expect(at().messages.at(-1)?.parts).toMatchObject([
      { type: 'files', attachments: [{ id, ...metadata }] },
      { type: 'text', text: 'Soup' },
    ]);
  });

  it('UIC-CHAT-14.1 uploads attached files with their progress', async () => {
    const { upload, calls } = createTestUpload();
    const { result } = renderController({ upload });
    act(() => result.current.props.composer.onAttach?.([photo()]));
    expect(result.current.props.composer.attachments).toEqual([
      expect.objectContaining({
        name: 'soup.png',
        mediaType: 'image/png',
        size: 6,
        status: 'uploading',
        progress: 0,
      }),
    ]);
    expect(calls[0]?.file.name).toBe('soup.png');
    act(() => calls[0]?.context.onProgress(0.5));
    expect(result.current.props.composer.attachments[0]?.progress).toBe(0.5);
    calls[0]?.resolve({ url: 'https://example.com/soup.png' });
    await settle();
    expect(result.current.props.composer.attachments[0]).toMatchObject({
      status: 'complete',
      url: 'https://example.com/soup.png',
      progress: undefined,
    });
  });

  it('UIC-CHAT-12.5 UIC-CHAT-14.2 consumes only files included in the saved queue edit', async () => {
    const { upload, calls } = createTestUpload();
    const { result } = renderController({ upload });
    const original = { id: 'queued', text: 'Original' };
    act(() => result.current.props.composer.onQueueChange([original]));
    act(() => result.current.props.composer.onAttach?.([photo(), notes()]));
    calls[0]?.resolve({});
    calls[1]?.resolve({});
    await settle();
    const [first, second] = result.current.props.composer.attachments;
    if (!second) throw new Error('Expected the second upload');
    const edit = {
      ...original,
      tokens: [],
      attachments: [{ id: second.id, name: second.name, mediaType: second.mediaType }],
    };
    act(() => result.current.props.composer.onQueueChange([edit], { type: 'edit', ...edit }));
    expect(result.current.queue).toEqual([edit]);
    expect(result.current.props.composer.attachments).toEqual([first]);
    act(() => result.current.steer(original.id));
    expect(result.current.messages[0]?.parts[0]).toEqual({
      type: 'files',
      attachments: edit.attachments,
    });
  });

  it('UIC-CHAT-14.1 ignores progress delivered after an upload settles', async () => {
    const { upload, calls } = createTestUpload();
    const { result } = renderController({ upload });
    act(() => result.current.props.composer.onAttach?.([photo(), notes()]));
    calls[0]?.resolve({});
    calls[1]?.reject(new Error('Offline'));
    await settle();
    const settled = result.current.props.composer.attachments;
    act(() => {
      calls[0]?.context.onProgress(0.4);
      calls[1]?.context.onProgress(0.6);
    });
    expect(result.current.props.composer.attachments).toBe(settled);
  });

  it('UIC-CHAT-14.1 marks a failed upload and uploads it again on retry', async () => {
    const { upload, calls } = createTestUpload();
    const { result } = renderController({ upload });
    act(() => result.current.props.composer.onAttach?.([photo(), notes()]));
    calls[0]?.reject(new Error('Too large.'));
    calls[1]?.reject('offline');
    await settle();
    const [first, second] = result.current.props.composer.attachments;
    expect(first).toMatchObject({ status: 'error', error: 'Too large.' });
    expect(second).toMatchObject({ status: 'error', error: undefined });
    act(() => result.current.props.composer.onRetryAttachment?.(first?.id ?? ''));
    expect(result.current.props.composer.attachments[0]).toMatchObject({
      status: 'uploading',
      progress: 0,
      error: undefined,
    });
    expect(calls).toHaveLength(3);
    calls[2]?.resolve({});
    await settle();
    expect(result.current.props.composer.attachments[0]?.status).toBe('complete');
  });

  it('UIC-CHAT-14.1 fails a file whose upload throws, starts the rest, and retries it', async () => {
    const { upload: deferredUpload, calls } = createTestUpload();
    const refusals = ['Too large.', 'Still too large.'];
    const upload = vi.fn((file: File, context: ChatUploadContext) => {
      const refusal = file.name === 'soup.png' ? refusals.shift() : undefined;
      if (refusal) throw new Error(refusal);
      return deferredUpload(file, context);
    });
    const { result } = renderController({ upload });
    act(() => result.current.props.composer.onAttach?.([photo(), notes()]));
    expect(upload).toHaveBeenCalledTimes(2);
    await settle();
    const [first, second] = result.current.props.composer.attachments;
    expect(first).toMatchObject({ status: 'error', error: 'Too large.' });
    expect(second).toMatchObject({ status: 'uploading' });
    calls[0]?.resolve({ url: 'https://example.com/notes.txt' });
    await settle();
    expect(result.current.props.composer.attachments[1]?.status).toBe('complete');

    act(() => result.current.props.composer.onRetryAttachment?.(first?.id ?? ''));
    await settle();
    expect(result.current.props.composer.attachments[0]).toMatchObject({
      status: 'error',
      error: 'Still too large.',
    });
    act(() => result.current.props.composer.onRetryAttachment?.(first?.id ?? ''));
    calls[1]?.resolve({ url: 'https://example.com/soup.png' });
    await settle();
    expect(result.current.props.composer.attachments[0]?.status).toBe('complete');
  });

  it('UIC-CHAT-14.1 removes a file and aborts its upload', async () => {
    const { upload, calls } = createTestUpload();
    const { result } = renderController({ upload });
    act(() => result.current.props.composer.onAttach?.([photo()]));
    act(() =>
      result.current.props.composer.onRemoveAttachment?.(
        result.current.props.composer.attachments[0]?.id ?? '',
      ),
    );
    expect(calls[0]?.context.signal.aborted).toBe(true);
    expect(result.current.props.composer.attachments).toEqual([]);
    calls[0]?.resolve({ url: 'late' });
    await settle();
    expect(result.current.props.composer.attachments).toEqual([]);
  });

  describe('with object URLs', () => {
    let made = 0;
    const revoked: string[] = [];
    beforeEach(() => {
      made = 0;
      revoked.length = 0;
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        value: () => `blob:local-${++made}`,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        configurable: true,
        value: (url: string) => revoked.push(url),
      });
    });
    afterEach(() => {
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    });

    it('UIC-CHAT-14.3 shows an image at once while it uploads and keeps it on the sent message', async () => {
      const { upload, calls } = createTestUpload();
      const { result, at } = renderController({ upload });
      act(() => result.current.props.composer.onAttach?.([photo(), notes()]));
      expect(result.current.props.composer.attachments).toEqual([
        expect.objectContaining({
          name: 'soup.png',
          status: 'uploading',
          thumbnailUrl: 'blob:local-1',
        }),
        expect.objectContaining({ name: 'notes.txt', thumbnailUrl: undefined }),
      ]);
      calls[0]?.resolve({ url: 'https://example.com/soup.png' });
      await settle();
      act(() => result.current.send({ text: 'Like this?' }));
      expect(at().messages.at(-1)?.parts[0]).toEqual({
        type: 'files',
        attachments: [
          expect.objectContaining({
            url: 'https://example.com/soup.png',
            thumbnailUrl: 'blob:local-1',
          }),
        ],
      });
      act(() => result.current.resetConversation());
      expect(revoked).toEqual([]);
    });

    it('UIC-CHAT-14.3 releases a preview the host replaces, removes or resets away', async () => {
      const { upload, calls } = createTestUpload();
      const { result } = renderController({ upload });
      act(() => result.current.props.composer.onAttach?.([photo(), photo(), photo()]));
      calls[0]?.resolve({ thumbnailUrl: 'https://example.com/soup-small.png' });
      await settle();
      expect(result.current.props.composer.attachments[0]?.thumbnailUrl).toBe(
        'https://example.com/soup-small.png',
      );
      expect(revoked).toEqual(['blob:local-1']);
      act(() =>
        result.current.props.composer.onRemoveAttachment?.(
          result.current.props.composer.attachments[1]?.id ?? '',
        ),
      );
      expect(revoked).toEqual(['blob:local-1', 'blob:local-2']);
      act(() => result.current.resetConversation());
      expect(revoked).toEqual(['blob:local-1', 'blob:local-2', 'blob:local-3']);
    });

    it('UIC-CHAT-14.3 releases the previews of a queued message that is removed or edited away, not of a sent one', async () => {
      const { upload, calls } = createTestUpload();
      const { result } = renderController({ upload });
      act(() => result.current.send({ text: 'Start' }));
      for (const text of ['One', 'Two', 'Three']) {
        act(() => result.current.props.composer.onAttach?.([photo()]));
        calls.at(-1)?.resolve({ url: '/soup.png' });
        await settle();
        act(() => result.current.send({ text }));
      }
      const [one, two, three] = result.current.queue;
      if (!one || !two || !three) throw new Error('Expected three queued messages');
      expect(revoked).toEqual([]);
      const { onQueueChange } = result.current.props.composer;
      act(() => onQueueChange?.([two, three], { type: 'remove', id: one.id }));
      expect(revoked).toEqual(['blob:local-1']);
      const edited = { ...two, attachments: [] };
      act(() =>
        onQueueChange?.([edited, three], {
          type: 'edit',
          id: two.id,
          text: two.text,
          tokens: [],
          attachments: [],
        }),
      );
      expect(revoked).toEqual(['blob:local-1', 'blob:local-2']);
      act(() => result.current.steer(three.id));
      act(() => result.current.resetConversation());
      expect(revoked).toEqual(['blob:local-1', 'blob:local-2']);
    });

    it('UIC-CHAT-14.3 releases the previews of files not sent yet as the chat unmounts', async () => {
      const { upload, calls } = createTestUpload();
      const { result, unmount } = renderController({ upload });
      act(() => result.current.send({ text: 'Start' }));
      act(() => result.current.props.composer.onAttach?.([photo()]));
      calls[0]?.resolve({ url: '/soup.png' });
      await settle();
      act(() => result.current.send({ text: 'Queued' }));
      act(() => result.current.props.composer.onAttach?.([photo(), notes()]));
      unmount();
      expect(revoked).toEqual(['blob:local-1', 'blob:local-2']);
    });

    it('UIC-CHAT-14.3 shows the previews again after the chat was hidden', async () => {
      const { upload, calls } = createTestUpload();
      let mode: 'hidden' | 'visible' = 'visible';
      const { send } = createTestSend();
      const { result, rerender } = renderHook(
        () => useChatController({ upload, send, currentUserId: 'ana', assistantId: 'helper' }),
        {
          wrapper: ({ children }: { children: ReactNode }) =>
            createElement(Activity, { mode }, children),
        },
      );
      act(() => result.current.send({ text: 'Start' }));
      act(() => result.current.props.composer.onAttach?.([photo()]));
      calls[0]?.resolve({ url: '/soup.png' });
      await settle();
      act(() => result.current.send({ text: 'Queued' }));
      act(() => result.current.props.composer.onAttach?.([photo()]));
      mode = 'hidden';
      rerender();
      expect(revoked).toEqual(['blob:local-1', 'blob:local-2']);
      mode = 'visible';
      rerender();
      const pictures = [
        ...result.current.queue.flatMap((message) => message.attachments ?? []),
        ...result.current.props.composer.attachments,
      ].map((file) => file.thumbnailUrl);
      expect(pictures).toEqual(['blob:local-3', 'blob:local-4']);
      expect(revoked).toEqual(['blob:local-1', 'blob:local-2']);
    });
  });

  it('UIC-CHAT-14.1 offers no attaching without upload', () => {
    const { result } = renderController();
    expect(result.current.props.composer.onAttach).toBeUndefined();
    expect(result.current.props.composer.onRemoveAttachment).toBeUndefined();
    expect(result.current.props.composer.onRetryAttachment).toBeUndefined();
    expect(result.current.props.composer.attachments).toEqual([]);
  });

  it('UIC-CHAT-14.2 sends the uploaded files with the next message', async () => {
    const { upload, calls } = createTestUpload();
    const { result, at } = renderController({ upload });
    act(() => result.current.props.composer.onAttach?.([photo(), notes()]));
    calls[0]?.resolve({ url: 'https://example.com/soup.png' });
    await settle();
    act(() => result.current.send({ text: 'Like this?' }));
    expect(at().messages.at(-1)?.parts).toEqual([
      {
        type: 'files',
        attachments: [
          expect.objectContaining({ name: 'soup.png', url: 'https://example.com/soup.png' }),
        ],
      },
      { type: 'text', text: 'Like this?' },
    ]);
    expect(result.current.props.composer.attachments).toEqual([
      expect.objectContaining({ name: 'notes.txt', status: 'uploading' }),
    ]);
  });

  it('UIC-CHAT-14.2 sends uploaded files without text, and queues them during a run', async () => {
    const { upload, calls } = createTestUpload();
    const { result, at } = renderController({ upload });
    act(() => result.current.send({ text: 'Hello' }));
    act(() => result.current.props.composer.onAttach?.([photo()]));
    calls[0]?.resolve({});
    await settle();
    act(() => result.current.send({ text: '' }));
    expect(result.current.queue).toEqual([
      expect.objectContaining({
        text: '',
        attachments: [expect.objectContaining({ name: 'soup.png' })],
      }),
    ]);
    at().push({ type: 'finish' });
    await settle();
    expect(at().messages.at(-1)?.parts).toEqual([
      { type: 'files', attachments: [expect.objectContaining({ name: 'soup.png' })] },
    ]);
  });

  it('UIC-CHAT-15.3 cancels uploads when the conversation resets', async () => {
    const { upload, calls } = createTestUpload();
    const { result } = renderController({ upload });
    act(() => result.current.props.composer.onAttach?.([photo()]));
    act(() => result.current.resetConversation());
    expect(calls[0]?.context.signal.aborted).toBe(true);
    expect(result.current.props.composer.attachments).toEqual([]);
    calls[0]?.resolve({ url: 'https://example.com/soup.png' });
    await settle();
    expect(result.current.props.composer.attachments).toEqual([]);
  });
});
