'use client';

// An image in a comment draft as the editor draws it: the picture at its place and size, its
// upload's progress or failure, and its menu of sizes, description and removal
// (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-3).

import { type RefObject, useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { useText } from '../../../core/provider.js';
import { commonStrings, contentStrings } from '../../../core/strings/index.js';
import { FallbackImage } from '../../../utils/fallback-image.js';
import { Button } from '../../button/button.js';
import { DropdownMenu } from '../../dropdown-menu/dropdown-menu.js';
import { InlineError } from '../../inline-error/inline-error.js';
import type { MenuEntry } from '../../menu/menu.js';
import type { ComposerImageView } from '../../message-composer/rich/composer-images.js';
import { Popover } from '../../popover/popover.js';
import { ProgressBar } from '../../progress-bar/progress-bar.js';
import { PlainTextField } from '../../text-field/plain-text-field.js';
import { commentComposerHooks as hooks } from '../comment-composer-hooks.js';
import {
  cancelImageUpload,
  readImageUpload,
  retryImageUpload,
  subscribeImageUpload,
} from '../comment-image-uploads.js';
import {
  type CommentImageData,
  type CommentImages,
  type CommentImageSize,
  commentImageSizes,
  isPendingImageSource,
  readCommentImage,
  readPendingImageId,
} from '../comment-images.js';
import { toImagePill } from './comment-image-insert.js';

/** The image a node holds, read from its raw text; its token's own fields when that fails. */
function readNodeImage({ pill }: ComposerImageView): CommentImageData {
  const image = pill.text ? readCommentImage(pill.text, 0) : null;
  return image ?? { source: pill.id, alt: pill.label };
}

/** Where the upload a pending image names is, kept in step as it moves on. */
function usePendingUpload(source: string) {
  const id = isPendingImageSource(source) ? readPendingImageId(source) : null;
  // Kept, since an upload lets its file go once nothing listens to it.
  const subscribe = useCallback(
    (listener: () => void) => (id === null ? () => undefined : subscribeImageUpload(id, listener)),
    [id],
  );
  const read = () => (id === null ? null : readImageUpload(id));
  // The snapshot is compared by identity: read the parts that change as primitives.
  const status = useSyncExternalStore(
    subscribe,
    () => read()?.state.status ?? null,
    () => null,
  );
  const progress = useSyncExternalStore(
    subscribe,
    () => {
      const state = read()?.state;
      return state?.status === 'uploading' ? (state.progress ?? -1) : -1;
    },
    () => -1,
  );
  return { id, status, progress: progress < 0 ? undefined : progress, upload: read() };
}

type PendingUpload = ReturnType<typeof usePendingUpload>;

/**
 * What the image shows: the upload's own preview while it is pending, else what the host resolves,
 * and its status: `uploading` or `failed`, `interrupted` for an upload this page no longer knows,
 * `missing` for a source the host does not keep or whose address, `brokenSrc`, did not load.
 */
function readImageView(
  pending: PendingUpload,
  resolve: () => string | null | undefined,
  brokenSrc: string | null,
) {
  const address = pending.id === null ? resolve() : pending.upload?.preview;
  const src = address && address !== brokenSrc ? address : null;
  if (pending.id === null) return { src, status: src ? undefined : ('missing' as const) };
  return { src, status: pending.status ?? 'interrupted' };
}

/** An upload's progress while it runs, and its failure with Retry while the page knows it. */
function UploadStatus({
  pending,
  status,
}: {
  pending: PendingUpload;
  status: ReturnType<typeof readImageView>['status'];
}) {
  const strings = useText(commonStrings, contentStrings);
  if (status === 'uploading') {
    return (
      <ProgressBar
        className={hooks.slotClass('image-progress')}
        aria-label={strings.imageUploading}
        size="sm"
        value={pending.progress === undefined ? undefined : pending.progress * 100}
        isIndeterminate={pending.progress === undefined}
      />
    );
  }
  if (status !== 'failed' && status !== 'interrupted') return null;
  const { id } = pending;
  return (
    <InlineError
      className={hooks.slotClass('image-error')}
      onRetry={status === 'failed' && id !== null ? () => retryImageUpload(id) : undefined}
    >
      {strings.imageUploadFailed}
    </InlineError>
  );
}

/** The size, description and removal choices of one image. */
function ImageMenu({
  image,
  onSize,
  onDescribe,
  onRemove,
}: {
  image: CommentImageData;
  onSize: (size: CommentImageSize) => void;
  onDescribe: () => void;
  onRemove: () => void;
}) {
  const strings = useText(commonStrings, contentStrings);
  const items: MenuEntry[] = [
    {
      type: 'section',
      id: 'size',
      title: strings.imageSizeTitle,
      items: commentImageSizes.map((size) => ({
        id: `size:${size}`,
        label: strings.imageSize(size),
        isSelected: image.size === size,
      })),
    },
    { type: 'separator', id: 'after-size' },
    { id: 'describe', label: strings.editImageDescription },
    { id: 'remove', label: strings.removeImage, tone: 'danger' },
  ];
  return (
    <DropdownMenu
      label={strings.imageOptions}
      iconOnly
      size="xs"
      placement="bottom end"
      className={hooks.slotClass('image-menu')}
      items={items}
      onAction={(key) => {
        const action = String(key);
        if (action === 'describe') onDescribe();
        if (action === 'remove') onRemove();
        const size = commentImageSizes.find((candidate) => action === `size:${candidate}`);
        if (size) onSize(size);
      }}
    />
  );
}

/** The image's description, edited in a popover beside it. */
function DescriptionEditor({
  alt,
  triggerRef,
  onClose,
  onSave,
}: {
  alt: string;
  triggerRef: RefObject<Element | null>;
  onClose: () => void;
  onSave: (alt: string) => void;
}) {
  const strings = useText(commonStrings, contentStrings);
  const [draft, setDraft] = useState(alt);
  const save = () => {
    onSave(draft.trim());
    onClose();
  };
  return (
    <Popover
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      triggerRef={triggerRef}
      title={strings.imageDescription}
      placement="bottom start"
      className={hooks.slotClass('image-description')}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <PlainTextField
          label={strings.imageDescription}
          labelLayout="control-only"
          value={draft}
          onChange={setDraft}
          autoFocus
        />
        <Button size="sm" variant="ghost" onPress={onClose}>
          {strings.cancel}
        </Button>
        <Button size="sm" variant="primary" type="submit">
          {strings.save}
        </Button>
      </form>
    </Popover>
  );
}

/** The picture itself: the host's address, the upload's own preview, or the alt text. */
function ImagePicture({
  src,
  alt,
  onFail,
}: {
  src: string | null;
  alt: string;
  onFail: (src: string) => void;
}) {
  const strings = useText(commonStrings, contentStrings);
  const missing = (
    <span className={hooks.slotClass('image-missing')}>{alt || strings.imageMissing}</span>
  );
  if (!src) return missing;
  return (
    <FallbackImage
      className={hooks.slotClass('image-picture')}
      src={src}
      alt={alt}
      fallback={missing}
      onFail={onFail}
      draggable={false}
      referrerPolicy="no-referrer"
      decoding="async"
    />
  );
}

/** An image in a comment draft, as `RichMessageField`'s `renderImage` draws it. */
export function CommentImageEdit({
  image: view,
  images,
  isEditable,
}: {
  image: ComposerImageView;
  images: CommentImages;
  isEditable: boolean;
}) {
  const image = readNodeImage(view);
  const write = (next: CommentImageData) => view.replace(toImagePill(next));
  const isAlone = view.standsAlone;
  const pending = usePendingUpload(image.source);
  const [isDescribing, setDescribing] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const remove = () => {
    if (pending.id !== null) cancelImageUpload(pending.id);
    view.remove();
  };
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const { src, status } = readImageView(pending, () => images.resolve(image.source), brokenSrc);
  return (
    <span
      ref={rootRef}
      {...hooks.slot('image', {
        placement: isAlone ? 'block' : 'inline',
        size: isAlone ? image.size : undefined,
        status,
        selected: view.isSelected,
      })}
    >
      <ImagePicture src={src} alt={image.alt} onFail={setBrokenSrc} />
      <UploadStatus pending={pending} status={status} />
      {isEditable ? (
        <ImageMenu
          image={image}
          onSize={(size) => write({ ...image, size })}
          onDescribe={() => setDescribing(true)}
          onRemove={remove}
        />
      ) : null}
      {isDescribing ? (
        <DescriptionEditor
          alt={image.alt}
          triggerRef={rootRef}
          onClose={() => setDescribing(false)}
          onSave={(alt) => write({ ...image, alt })}
        />
      ) : null}
    </span>
  );
}
