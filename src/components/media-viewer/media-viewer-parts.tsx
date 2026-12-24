'use client';

import { memo, type ReactNode, type RefObject, useRef } from 'react';
import { DownloadGlyph, RotateGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, mediaStrings } from '../../core/strings/index.js';
import { FallbackImage } from '../../utils/fallback-image.js';
import { getFileGlyph } from '../../utils/file-glyph.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useFocusRecovery } from '../../utils/use-focus-recovery.js';
import { useScrollStripOverflow } from '../../utils/use-scroll-strip-overflow.js';
import { Button } from '../button/button.js';
import { Icon } from '../icon/icon.js';
import { Link } from '../link/link.js';
import { ZoomControlBase } from '../zoom-control/zoom-control.js';

/** One file a media viewer shows: an image it draws itself, or another file the caller renders. */
export interface MediaViewerItem {
  /** Unique among the viewer's items. Keep it for a new image URL to preserve zoom, turn and pan. */
  id: Key;
  /** The image's URL, or the file's for the caller's `renderItem`. */
  src: string;
  /** The title while the item shows, and its thumbnail's name. */
  name: string;
  /** The MIME type. Images (`image/*`, or no type) draw built in; other files go to `renderItem`. */
  type?: string | undefined;
  /** The image's text alternative. Defaults to `name`. */
  alt?: string | undefined;
  /** Describes the item under the title. */
  caption?: ReactNode;
  /** A smaller image for the thumbnail strip. Defaults to `src` for an image. */
  thumbnailUrl?: string | undefined;
  /** Where the file downloads from; the viewer then offers a Download link. */
  downloadUrl?: string | undefined;
}

export const mediaViewerHooks = createHooks('media-viewer', [
  'stage',
  'previous',
  'next',
  'viewport',
  'canvas',
  'image',
  'content',
  'loading',
  'error',
  'retry',
  'fallback',
  'fallback-icon',
  'counter',
  'zoom',
  'rotate',
  'download',
  'thumbnails',
  'thumbnail',
  'thumbnail-image',
  'thumbnail-icon',
]);

const hooks = mediaViewerHooks;

/** Whether the viewer draws the item itself, as an image. */
export function isImageItem(item: MediaViewerItem): boolean {
  return !item.type || item.type.toLowerCase().startsWith('image/');
}

interface MediaHeaderActionsProps {
  item: MediaViewerItem;
  onDownload: ((key: Key) => void) | undefined;
  dialogRef: RefObject<HTMLDivElement | null>;
  /** A same-item refresh can disable the very control holding keyboard focus. */
  refreshFocusRef: RefObject<HTMLDivElement | null> | null;
  /** The image loaded, so zooming and turning it mean something. */
  isImageReady: boolean;
  position: number;
  count: number;
  zoom: number;
  /** The zoom the zoom control's reset button returns to; `undefined` leaves the button out. */
  resetZoom: number | undefined;
  onZoomChange: (zoom: number) => void;
  onRotate: () => void;
}

function isDisabledImageControl(element: Element) {
  return (
    element.matches(':disabled') &&
    element.closest(`.${hooks.slotClass('zoom')}, .${hooks.slotClass('rotate')}`) !== null
  );
}

/** The header's position, zoom and rotate controls for an image, and the Download action. */
export function MediaHeaderActions(props: MediaHeaderActionsProps) {
  const { item, position, count, zoom } = props;
  useFocusRecovery(props.dialogRef, () => props.refreshFocusRef?.current, {
    isUnavailable: isDisabledImageControl,
    preventScroll: true,
  });
  const strings = useText(commonStrings, contentStrings, mediaStrings);
  return (
    <>
      {count > 1 ? (
        <span {...hooks.slot('counter')} aria-live="polite">
          {strings.stepOfTotal(position, count)}
        </span>
      ) : null}
      {isImageItem(item) ? (
        <>
          <ZoomControlBase
            className={hooks.slotClass('zoom')}
            isDisabled={!props.isImageReady}
            value={zoom}
            onChange={props.onZoomChange}
            resetValue={props.resetZoom}
          />
          <Button
            className={hooks.slotClass('rotate')}
            icon={RotateGlyph}
            label={strings.rotateClockwise}
            size="sm"
            isDisabled={!props.isImageReady}
            onPress={props.onRotate}
          />
        </>
      ) : null}
      {item.downloadUrl && props.onDownload ? (
        <Button
          className={hooks.slotClass('download')}
          icon={DownloadGlyph}
          label={strings.downloadFile(fileNameText(item.name))}
          size="sm"
          onPress={() => props.onDownload?.(item.id)}
        />
      ) : item.downloadUrl ? (
        <Link
          className={hooks.slotClass('download')}
          href={item.downloadUrl}
          download={item.name}
          // Browsers ignore `download` for another origin and follow the link instead; a new tab
          // keeps the viewer and the page open, and a same-origin file still downloads.
          target="_blank"
          aria-label={strings.downloadFile(fileNameText(item.name))}
          isStandalone
        >
          <Icon icon={DownloadGlyph} />
        </Link>
      ) : null}
    </>
  );
}

interface MediaThumbnailProps {
  item: MediaViewerItem;
  isCurrent: boolean;
  onSelect: (key: Key) => void;
}

/** One item's thumbnail, memoized so that a step draws only the two whose current mark changes. */
const MediaThumbnail = memo(function MediaThumbnail({
  item,
  isCurrent,
  onSelect,
}: MediaThumbnailProps) {
  const url = item.thumbnailUrl ?? (isImageItem(item) ? item.src : undefined);
  const glyph = (
    <Icon icon={getFileGlyph(item.type)} className={hooks.slotClass('thumbnail-icon')} />
  );
  return (
    <Button
      className={hooks.slotClass('thumbnail')}
      variant="ghost"
      aria-label={fileNameText(item.name)}
      aria-current={isCurrent || undefined}
      onPress={() => onSelect(item.id)}
    >
      {url ? (
        // Thumbnails out of the strip's view wait until it scrolls them near; a failed one shows
        // the type glyph.
        <FallbackImage
          {...hooks.slot('thumbnail-image')}
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          fallback={glyph}
        />
      ) : (
        glyph
      )}
    </Button>
  );
});

/** The thumbnail strip: one button per item, the current one marked, each showing that item. */
export function MediaThumbnails({
  items,
  current,
  onSelect,
}: {
  items: readonly MediaViewerItem[];
  current: Key;
  /** Kept between renders, so the thumbnails that stay as they are do not draw again. */
  onSelect: (key: Key) => void;
}) {
  const strings = useText(commonStrings, contentStrings, mediaStrings);
  const stripRef = useRef<HTMLDivElement>(null);
  // The vertical wheel scrolls the strip sideways, and the page stays put while it overflows.
  useScrollStripOverflow(stripRef);
  return (
    <div ref={stripRef} {...hooks.slot('thumbnails')} role="group" aria-label={strings.thumbnails}>
      {items.map((item) => (
        <MediaThumbnail
          key={toKeyIdentity(item.id)}
          item={item}
          isCurrent={Object.is(item.id, current)}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
