'use client';

import { type RefObject, useCallback, useContext, useState } from 'react';
import { CloseGlyph, DownloadGlyph, type GlyphComponent } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import { useText } from '../../core/provider.js';
import { attachmentStrings, commonStrings, mediaStrings } from '../../core/strings/index.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { formatBytes } from '../../utils/format-bytes.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { untrustedImageProps } from '../../utils/safe-url.js';
import { Button } from '../button/button.js';
import { Icon } from '../icon/icon.js';
import { Link } from '../link/link.js';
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
 * The image to show, until it fails to load: a broken image falls back to the file chip. Only the
 * src that failed is broken, so an error of a departed src never hides the current one.
 */
export function useThumbnail(src: string | undefined): ThumbnailState {
  const [brokenSrc, setBrokenSrc] = useState<string | undefined>(undefined);
  return {
    src: src === brokenSrc ? undefined : src,
    onError: setBrokenSrc,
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
 * The thumbnail image: a new element per src, so a departed request's events never reach it, and
 * an image that failed before its handler was attached (before hydration) is settled as broken.
 */
function ThumbnailImage({
  src,
  alt,
  size,
  onError,
}: {
  src: string;
  alt: string;
  size: ImageSize;
  onError: (src: string) => void;
}) {
  const fail = useCallback(() => onError(src), [onError, src]);
  const settleEarly = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image?.complete || image.naturalWidth > 0) return;
      // An image without intrinsic size, such as some SVG, has no width once loaded either.
      if (typeof image.decode !== 'function') return fail();
      image.decode().catch(() => {
        if (image.isConnected) fail();
      });
    },
    [fail],
  );
  return (
    <img
      ref={settleEarly}
      {...hooks.slot('thumbnail')}
      {...untrustedImageProps}
      src={src}
      alt={alt}
      width={size?.width}
      height={size?.height}
      onError={fail}
    />
  );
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
  if (!onPreview) {
    return <ThumbnailImage key={src} src={src} alt={name} size={size} onError={onError} />;
  }
  return (
    <Button
      className={hooks.slotClass('preview')}
      variant="ghost"
      aria-label={strings.viewAttachment(name)}
      onPress={onPreview}
    >
      <ThumbnailImage key={src} src={src} alt="" size={size} onError={onError} />
    </Button>
  );
}

interface AttachmentChipProps {
  glyph: GlyphComponent;
  name: string;
  size: number | undefined;
  locale: string;
}

/** A file attachment's chip: its type glyph (decorative), its name and its size. */
export function AttachmentChip({ glyph, name, size, locale }: AttachmentChipProps) {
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

/** Whether `href` is a URL of `page`'s own origin, `blob:` or `data:`, which `download` saves. */
function isDownloadableFrom(href: string, page: Location): boolean {
  try {
    const url = new URL(href, page.href);
    return url.protocol === 'blob:' || url.protocol === 'data:' || url.origin === page.origin;
  } catch {
    return true;
  }
}

/**
 * Whether the page the control is in can download `href` under a name. Browsers ignore `download`
 * for any other origin and follow the link. The first render, as on the server, counts every URL as
 * downloadable; the control corrects it from its own page's address once it is in the page.
 */
function useIsDownloadable(href: string) {
  const [element, setElement] = useState<HTMLAnchorElement | HTMLSpanElement | null>(null);
  const isDownloadable = element
    ? isDownloadableFrom(href, getOwnerWindow(element).location)
    : true;
  return { isDownloadable, ref: setElement };
}

/**
 * Downloads the file under its name: a link, or a button that hands the download to the host. A
 * file on another origin, which browsers follow instead of downloading, opens in a new tab, marked
 * as the library's links mark one, so it never replaces the application.
 */
export function AttachmentDownload({
  href,
  name,
  onDownload,
}: {
  href: string;
  name: string;
  onDownload?: (() => void) | undefined;
}) {
  const strings = useText(attachmentStrings, commonStrings, mediaStrings);
  const label = strings.downloadFile(fileNameText(name));
  const { isDownloadable, ref } = useIsDownloadable(href);
  if (onDownload) {
    return (
      <Button
        className={hooks.slotClass('download')}
        icon={DownloadGlyph}
        label={label}
        size="sm"
        onPress={onDownload}
      />
    );
  }
  return (
    <Link
      ref={ref}
      className={hooks.slotClass('download')}
      href={href}
      download={name}
      target={isDownloadable ? undefined : '_blank'}
      aria-label={label}
      isStandalone
    >
      <Icon icon={DownloadGlyph} />
    </Link>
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
