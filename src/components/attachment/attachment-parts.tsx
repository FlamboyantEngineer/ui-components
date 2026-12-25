'use client';

import { type RefObject, useContext, useState } from 'react';
import { CloseGlyph, type GlyphComponent } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import { useText } from '../../core/provider.js';
import { attachmentStrings, commonStrings, mediaStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { SettledImage } from '../../utils/fallback-image.js';
import { formatBytes } from '../../utils/format-bytes.js';
import { untrustedImageProps } from '../../utils/safe-url.js';
import { Button } from '../button/button.js';
import { Icon } from '../icon/icon.js';
import { ProgressBar } from '../progress-bar/progress-bar.js';
import { AttachmentRemovalContext } from './attachment-context.js';

export const attachmentHooks = createHooks(
  'attachment',
  [
    'preview',
    'thumbnail',
    'icon',
    'name',
    'size',
    'progress',
    'error',
    'download',
    'remove',
    'media',
    'content',
    'title',
    'description',
    'actions',
    'action',
  ],
  {
    root: 'attachment',
    media: 'attachment-media',
    content: 'attachment-content',
    title: 'attachment-title',
    description: 'attachment-description',
    actions: 'attachment-actions',
    action: 'attachment-action',
    name: 'attachment-title',
    size: 'attachment-description',
    thumbnail: 'attachment-media',
    icon: 'attachment-media',
    remove: 'attachment-action',
    download: 'attachment-action',
  },
);

const hooks = attachmentHooks;

interface ThumbnailState {
  src: string | undefined;
  onError: (src: string) => void;
}

/**
 * The first image of `sources` that has not failed to load: a broken one gives way to the next, and
 * the last to the file chip. A source that left is forgotten, so its error never hides another and
 * it is tried afresh when it comes back.
 */
export function useThumbnail(sources: readonly string[]): ThumbnailState {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const broken = failed.filter((src) => sources.includes(src));
  if (broken.length !== failed.length) setFailed(broken);
  return {
    src: sources.find((src) => !broken.includes(src)),
    onError: (src) => setFailed((current) => [...current, src]),
  };
}

/** An image's size in whole pixels, which its thumbnail carries as `width` and `height`. */
type ImageSize = { width: number; height: number } | undefined;

interface AttachmentThumbnailProps extends ThumbnailState {
  src: string;
  name: string;
  size: ImageSize;
  onPreview: (() => void) | undefined;
}

/**
 * An image attachment's thumbnail: a button that opens its preview, named for viewing the file,
 * else the image itself, named by the file name, since no name shows beside it.
 */
export function AttachmentThumbnail({
  src,
  name,
  size,
  onPreview,
  onError,
}: AttachmentThumbnailProps) {
  const strings = useText(attachmentStrings, commonStrings, mediaStrings);
  const image = (
    <SettledImage
      key={src}
      {...hooks.slot('thumbnail')}
      {...untrustedImageProps}
      src={src}
      alt={onPreview ? '' : name}
      width={size?.width}
      height={size?.height}
      onFail={onError}
    />
  );
  if (!onPreview) return image;
  return (
    <Button
      className={hooks.slotClass('preview')}
      variant="ghost"
      aria-label={strings.viewAttachment(name)}
      onPress={onPreview}
    >
      {image}
    </Button>
  );
}

interface AttachmentChipProps {
  glyph: GlyphComponent;
  name: string;
  size: number | undefined;
}

/** A file attachment's chip: its type glyph (decorative), its name and its size. */
export function AttachmentChip({ glyph, name, size }: AttachmentChipProps) {
  const { locale } = useLocale();
  return (
    <>
      <Icon icon={glyph} className={hooks.slotClass('icon')} />
      <bdi {...hooks.slot('name')}>{name}</bdi>
      {size === undefined ? null : <span {...hooks.slot('size')}>{formatBytes(size, locale)}</span>}
    </>
  );
}

/** The upload's progress, named for the file: measured from `progress` (0 to 1), else indeterminate. */
export function AttachmentProgress({ name, progress }: { name: string; progress?: number }) {
  const strings = useText(attachmentStrings, commonStrings, mediaStrings);
  return (
    <ProgressBar
      className={hooks.slotClass('progress')}
      aria-label={strings.attachmentUploading(name)}
      size="sm"
      value={progress === undefined ? undefined : progress * 100}
      isIndeterminate={progress === undefined}
    />
  );
}

/**
 * The remove button of a composer's attachment. It registers with the attachment list, which moves
 * focus when the attachment leaves, and hands itself to `buttonRef` for the attachment's own focus.
 */
export function AttachmentRemove({
  id,
  name,
  buttonRef,
  onRemove,
}: {
  id: string;
  name: string;
  buttonRef: RefObject<HTMLElement | null>;
  onRemove: () => void;
}) {
  const strings = useText(attachmentStrings, commonStrings, mediaStrings);
  const removal = useContext(AttachmentRemovalContext);
  return (
    <Button
      className={hooks.slotClass('remove')}
      icon={CloseGlyph}
      label={strings.removeItem(name)}
      size="sm"
      ref={(button) => {
        buttonRef.current = button;
        removal?.register(id, button);
      }}
      onPress={() => {
        removal?.willRemove(id);
        onRemove();
      }}
    />
  );
}
