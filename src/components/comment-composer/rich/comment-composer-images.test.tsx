import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { dataTransfer } from '../../../../test/data-transfer.js';
import { installEditorDom } from '../../../../test/rich-text-fixtures.js';
import { CommentComposer, type CommentComposerProps } from '../comment-composer.js';
import type { CommentImageOptions, CommentImageUpload } from '../comment-images.js';
import { createCommentImages } from './create-comment-images.js';

installEditorDom();

const png = (name: string) => new File(['png'], name, { type: 'image/png' });

/** A host that stores each file under the next asset id, once the test lets it. */
function createHost(options: Partial<CommentImageOptions> = {}) {
  const pending: ((answer: CommentImageUpload) => void)[] = [];
  let count = 0;
  const upload = vi.fn<CommentImageOptions['upload']>(
    () =>
      new Promise((resolve) => {
        pending.push(resolve);
      }),
  );
  const images = createCommentImages({
    upload,
    resolve: (source) =>
      source.startsWith('asset:') ? `https://cdn.test/${source.slice(6)}.png` : null,
    ...options,
  });
  /** Stores every upload waiting so far. */
  const store = () => {
    for (const resolve of pending.splice(0)) {
      count += 1;
      resolve({ source: `asset:${count}` });
    }
  };
  return { images, upload, store };
}

function renderComposer(props: Partial<CommentComposerProps> = {}, host = createHost()) {
  const user = userEvent.setup();
  const onSubmit = vi.fn<(text: string) => void>();
  const view = render(<CommentComposer onSubmit={onSubmit} images={host.images} {...props} />);
  const box = screen.getByRole('textbox', { name: 'Add a comment' });
  return { ...view, ...host, user, onSubmit, box };
}

const chooser = (container: HTMLElement) => {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('The composer has no file chooser.');
  return input;
};

describe('CommentComposer images', () => {
  it('UIC-COMMENT-COMPOSER-3.2 UIC-MESSAGE-COMPOSER-4.15 stores a pasted image and puts it on its own line at the caret', async () => {
    const { user, box, upload, store, onSubmit } = renderComposer();
    await user.click(box);
    await user.keyboard('Before');
    await user.paste(dataTransfer({ files: [png('shot.png')] }));
    expect(upload).toHaveBeenCalledWith(
      expect.any(File),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    const progress = await screen.findByRole('progressbar', { name: 'Uploading image' });
    expect(progress).toBeInTheDocument();
    const submit = screen.getByRole('button', { name: 'Comment' });
    expect(submit).toBeDisabled();
    store();
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
    await user.keyboard('After');
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledWith('Before\n![](asset:1)\nAfter');
  });

  it('UIC-COMMENT-COMPOSER-3.2 adds chosen files from the image button as one row', async () => {
    const { container, user, box, store, onSubmit } = renderComposer();
    const button = screen.getByRole('button', { name: 'Add image' });
    expect(button).toHaveClass('ui-comment-composer__add-image');
    expect(chooser(container)).toHaveAttribute('accept', 'image/*');
    await user.click(box);
    await user.upload(chooser(container), [png('a.png'), png('b.png')]);
    await waitFor(() => expect(screen.getAllByRole('progressbar')).toHaveLength(2));
    store();
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
    const pictures = box.querySelectorAll('img');
    expect(Array.from(pictures, (image) => image.getAttribute('src'))).toEqual([
      'https://cdn.test/1.png',
      'https://cdn.test/2.png',
    ]);
    expect(box.querySelector('.ui-comment-composer__image')).toHaveAttribute(
      'data-placement',
      'block',
    );
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith('![](asset:1) ![](asset:2)\n');
  });

  it('UIC-COMMENT-COMPOSER-3.4 sizes, describes and removes an image from its menu', async () => {
    const { user, box, store, onSubmit } = renderComposer({
      defaultValue: 'See ![Pump](asset:4) here',
    });
    await user.click(box);
    const image = await waitFor(() => {
      const found = box.querySelector('.ui-comment-composer__image');
      expect(found).not.toBeNull();
      return found;
    });
    expect(image).toHaveAttribute('data-placement', 'inline');
    expect(within(box).getByRole('img', { name: 'Pump' })).toHaveAttribute(
      'src',
      'https://cdn.test/4.png',
    );
    await user.click(within(box).getByRole('button', { name: 'Image options' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Small' }));
    await user.click(within(box).getByRole('button', { name: 'Image options' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit description' }));
    const description = screen.getByRole('textbox', { name: 'Image description' });
    await user.clear(description);
    await user.type(description, 'Pump curve{Enter}');
    await user.click(screen.getByRole('button', { name: 'Comment' }));
    expect(onSubmit).toHaveBeenLastCalledWith('See ![Pump curve|small](asset:4) here');
    store();
  });

  it('UIC-COMMENT-COMPOSER-3.4 removes an image with its menu', async () => {
    const onChange = vi.fn<(value: string) => void>();
    const { user, box } = renderComposer({ defaultValue: '![A](asset:1)\nText', onChange });
    await user.click(box);
    await user.click(within(box).getByRole('button', { name: 'Image options' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove image' }));
    expect(within(box).queryByRole('img')).not.toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith('\nText');
  });

  it('UIC-COMMENT-COMPOSER-3.2 refuses a file that is not an image, or too large', async () => {
    const { user, box, upload } = renderComposer({}, createHost({ maxBytes: 2 }));
    await user.click(box);
    await user.paste(
      dataTransfer({ files: [new File(['%PDF'], 'spec.pdf', { type: 'application/pdf' })] }),
    );
    await user.paste(dataTransfer({ files: [png('big.png')] }));
    expect(upload).not.toHaveBeenCalled();
    expect(screen.getByText('1 file is not an image this comment can take.')).toBeInTheDocument();
  });

  it('UIC-COMMENT-COMPOSER-3.2 offers the host picker beside uploading with choose', async () => {
    const choose = vi.fn(() => Promise.resolve([{ source: 'asset:7', alt: 'Diagram' }]));
    const { user, box, onSubmit } = renderComposer({}, createHost({ choose }));
    await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Add image' }));
    expect(screen.getByRole('menuitem', { name: 'Upload image' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Choose image' }));
    expect(await within(box).findByRole('img', { name: 'Diagram' })).toBeInTheDocument();
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith('![Diagram](asset:7)\n');
  });

  it('UIC-COMMENT-COMPOSER-3.5 shows an image whose source the host does not keep as its alt text', async () => {
    const { user, box } = renderComposer({ defaultValue: '![Outside](https://example.com/a.png)' });
    await user.click(box);
    expect(await within(box).findByText('Outside')).toHaveClass(
      'ui-comment-composer__image-missing',
    );
    expect(within(box).queryByRole('img')).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-COMPOSER-2.6 UIC-COMMENT-COMPOSER-3.2 opens the image menu on the first press of a deferred composer', async () => {
    const choose = vi.fn(() => Promise.resolve([{ source: 'asset:7', alt: 'Diagram' }]));
    const { user, onSubmit } = renderComposer(
      { deferMentions: true, defaultValue: 'Before' },
      createHost({ choose }),
    );
    const button = screen.getByRole('button', { name: 'Add image' });
    await user.click(button);
    await user.click(await screen.findByRole('menuitem', { name: 'Choose image' }));
    const box = screen.getByRole('textbox', { name: 'Add a comment' });
    expect(await within(box).findByRole('img', { name: 'Diagram' })).toBeInTheDocument();
    await user.keyboard('After{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith('Before\n![Diagram](asset:7)\nAfter');
  });

  it('UIC-COMMENT-COMPOSER-2.6 keeps focus on the image button of a deferred composer', async () => {
    const { container } = renderComposer({ deferMentions: true });
    const button = screen.getByRole('button', { name: 'Add image' });
    act(() => button.focus());
    await waitFor(() => expect(container.querySelector('textarea')).toBeNull());
    expect(container.firstElementChild).not.toHaveAttribute('data-deferred');
    expect(button).toHaveFocus();
  });

  it('UIC-COMMENT-COMPOSER-2.6 UIC-COMMENT-COMPOSER-3.2 takes an image dropped on a deferred composer', async () => {
    const { container, upload } = renderComposer({
      deferMentions: true,
      defaultValue: 'Before',
    });
    const box = screen.getByRole('textbox', { name: 'Add a comment' });
    const files = { dataTransfer: dataTransfer({ files: [png('shot.png')] }) };
    expect(fireEvent.dragOver(box, files)).toBe(false);
    expect(fireEvent.drop(box, files)).toBe(false);
    expect(await screen.findByRole('progressbar', { name: 'Uploading image' })).toBeInTheDocument();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(container.firstElementChild).not.toHaveAttribute('data-deferred');
    expect(screen.getByRole('textbox', { name: 'Add a comment' })).toHaveTextContent('Before');
  });

  it('UIC-COMMENT-COMPOSER-2.6 leaves dropped text, and files on a disabled composer, to the browser', () => {
    const { rerender, images, onSubmit } = renderComposer({ deferMentions: true });
    const box = screen.getByRole('textbox', { name: 'Add a comment' });
    const text = { dataTransfer: dataTransfer({ data: { 'text/plain': 'word' } }) };
    expect(fireEvent.drop(box, text)).toBe(true);
    rerender(<CommentComposer onSubmit={onSubmit} images={images} deferMentions isDisabled />);
    const files = { dataTransfer: dataTransfer({ files: [png('shot.png')] }) };
    expect(fireEvent.drop(box, files)).toBe(true);
  });

  it.each([
    ['a source with a space', 'https://cdn.test/my file.png'],
    ['a source longer than a token holds', `data:image/png;base64,${'A'.repeat(3000)}`],
    ['an empty source', ''],
  ])('UIC-COMMENT-COMPOSER-3.3 fails an upload that answers with %s', async (_name, source) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const upload = vi.fn(() => Promise.resolve({ source }));
    const { user, box } = renderComposer({}, { ...createHost({ upload }), upload });
    await user.click(box);
    await user.paste(dataTransfer({ files: [png('shot.png')] }));
    expect(await screen.findByText('The image could not be uploaded.')).toBeInTheDocument();
    await user.keyboard('x');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(upload).toHaveBeenCalledTimes(2);
    expect(box).toHaveTextContent('x');
  });

  it('UIC-COMMENT-COMPOSER-3.2 leaves out a chosen image whose source no token holds', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const choose = vi.fn(() =>
      Promise.resolve([{ source: 'not a source' }, { source: 'asset:7', alt: 'Diagram' }]),
    );
    const { user, box } = renderComposer({}, createHost({ choose }));
    await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Add image' }));
    await user.click(screen.getByRole('menuitem', { name: 'Choose image' }));
    expect(await within(box).findByRole('img', { name: 'Diagram' })).toBeInTheDocument();
    expect(box.querySelectorAll('.ui-comment-composer__image')).toHaveLength(1);
  });
});
