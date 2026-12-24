import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dataTransfer } from '../../../../test/data-transfer.js';
import { deferred } from '../../../../test/deferred.js';
import { installEditorDom } from '../../../../test/rich-text-fixtures.js';
import { CommentComposer, type CommentComposerProps } from '../comment-composer.js';
import type { CommentImageUpload, CommentImageUploadOptions } from '../comment-images.js';
import { createCommentImages } from './create-comment-images.js';

installEditorDom();

/** The object URLs the page holds, as the browser would count them. */
const live = new Set<string>();
const { createObjectURL, revokeObjectURL } = URL;
let made = 0;

beforeEach(() => {
  live.clear();
  URL.createObjectURL = () => {
    made += 1;
    const url = `blob:${made}`;
    live.add(url);
    return url;
  };
  URL.revokeObjectURL = (url) => {
    live.delete(url);
  };
});

afterEach(() => {
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
});

/** A composer whose upload answers once the test settles it, with the last upload's signal. */
function renderUploading(props: Partial<CommentComposerProps> = {}) {
  const user = userEvent.setup();
  const answer = deferred<CommentImageUpload>();
  const signals: AbortSignal[] = [];
  const images = createCommentImages({
    upload: (_file: File, { signal }: CommentImageUploadOptions) => {
      signals.push(signal);
      return answer.promise;
    },
    resolve: (source) => `https://cdn.test/${source}`,
  });
  const view = render(<CommentComposer onSubmit={vi.fn()} images={images} {...props} />);
  const box = screen.getByRole('textbox', { name: 'Add a comment' });
  const paste = async () => {
    await user.click(box);
    await user.paste(
      dataTransfer({ files: [new File(['png'], 'shot.png', { type: 'image/png' })] }),
    );
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(live.size).toBe(1);
  };
  return { ...view, user, answer, signals, box, paste, images };
}

describe('Comment image uploads that end', () => {
  it('UIC-COMMENT-COMPOSER-3.3 lets the file go once the stored picture took its place', async () => {
    const { answer, box, paste } = renderUploading();
    await paste();
    answer.resolve({ source: 'asset:1' });
    await waitFor(() =>
      expect(box.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/asset:1'),
    );
    expect(live.size).toBe(0);
  });

  it('UIC-COMMENT-COMPOSER-3.3 aborts a running upload when the draft is cancelled', async () => {
    const { user, signals, paste } = renderUploading();
    await paste();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(signals[0]?.aborted).toBe(true);
    expect(live.size).toBe(0);
  });

  it('UIC-COMMENT-COMPOSER-3.3 keeps the upload of a deleted image for Undo, and aborts it with the composer', async () => {
    const { user, signals, box, paste, unmount } = renderUploading();
    await paste();
    await user.keyboard('{Backspace}{Backspace}');
    expect(box.querySelector('.ui-comment-composer__image')).toBeNull();
    expect(signals[0]?.aborted).toBe(false);
    unmount();
    expect(signals[0]?.aborted).toBe(true);
    expect(live.size).toBe(0);
  });

  it('UIC-COMMENT-COMPOSER-3.3 aborts the upload of a deleted image once the comment is sent', async () => {
    const onSubmit = vi.fn();
    const { user, signals, box, paste } = renderUploading({ onSubmit });
    await paste();
    await user.keyboard('{Control>}a{/Control}{Backspace}');
    await user.type(box, 'hi');
    expect(signals[0]?.aborted).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Comment' }));
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('hi');
    expect(signals[0]?.aborted).toBe(true);
    expect(live.size).toBe(0);
  });

  it('UIC-COMMENT-COMPOSER-3.3 keeps the upload a draft still names when its composer unmounts', async () => {
    const onChange = vi.fn<(text: string) => void>();
    const { signals, answer, paste, images, unmount } = renderUploading({ onChange });
    await paste();
    const draft = onChange.mock.lastCall?.[0] ?? '';
    unmount();
    expect(signals[0]?.aborted).toBe(false);
    answer.resolve({ source: 'asset:2' });
    await waitFor(() => expect(live.size).toBe(0));
    render(<CommentComposer onSubmit={vi.fn()} images={images} defaultValue={draft} />);
    const box = screen.getByRole('textbox', { name: 'Add a comment' });
    await waitFor(() =>
      expect(box.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/asset:2'),
    );
  });
});
