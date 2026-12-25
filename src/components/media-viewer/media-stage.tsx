'use client';

import type { ReactNode, RefObject } from 'react';
import { ChevronLeftGlyph, ChevronRightGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { commonStrings, mediaStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { getFileGlyph } from '../../utils/file-glyph.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { layoutMedia, type MediaSize } from '../../utils/layout-media.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { useZoomViewport } from '../../utils/use-zoom-viewport.js';
import { Button } from '../button/button.js';
import { Icon } from '../icon/icon.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import {
  isImageItem,
  mediaViewerHooks as hooks,
  type MediaViewerItem,
} from './media-viewer-parts.js';
import type { MediaImageRequest } from './use-image-request.js';

interface MediaStageProps {
  item: MediaViewerItem;
  zoom: number;
  rotation: number;
  /** Steps the zoom from the wheel and returns the zoom asked for; `undefined` leaves the wheel be. */
  onWheelStep: ((direction: 1 | -1) => number | undefined) | undefined;
  /** The scrolling viewport, which takes focus when the viewer opens. */
  viewportRef: RefObject<HTMLDivElement | null>;
  /** Moves to the previous item; `undefined` at the first. */
  onPrevious: (() => void) | undefined;
  /** Moves to the next item; `undefined` at the last. */
  onNext: (() => void) | undefined;
  /** Several items: the stage shows the previous and next buttons. */
  hasSiblings: boolean;
  renderItem: ((item: MediaViewerItem) => ReactNode) | undefined;
  /** The shown image's request. */
  request: MediaImageRequest;
}

/** The image, fitted to the viewport, zoomed and turned, in a canvas the viewport scrolls. */
function MediaImage({
  item,
  zoom,
  rotation,
  stage,
  request,
  viewportRef,
  onWheelStep,
}: Pick<
  MediaStageProps,
  'item' | 'zoom' | 'rotation' | 'request' | 'viewportRef' | 'onWheelStep'
> & {
  stage: MediaSize | null;
}) {
  const { canvasRef, saveCentre } = useZoomViewport({
    viewportRef,
    zoom,
    onStep: onWheelStep,
    isReady: request.status === 'loaded',
  });
  const { natural } = request;
  const settle = (size: MediaSize | null) => {
    // Capture the old geometry before a smaller canvas or a failure can clamp the scroll.
    if (natural && request.status === 'loading') saveCentre();
    request.settle(request.id, size);
  };
  const layout = natural && stage ? layoutMedia({ natural, stage, zoom, rotation }) : null;
  if (request.status === 'failed') {
    return (
      <MediaImageError
        item={item}
        onRetry={() => {
          viewportRef.current?.focus({ preventScroll: true });
          request.retry();
        }}
      />
    );
  }
  const image = (
    <img
      key={request.id}
      {...hooks.slot('image')}
      src={item.src}
      alt={item.alt ?? fileNameText(item.name)}
      onLoad={(event) => {
        const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
        // A response that decodes to nothing is no image.
        settle(width > 0 && height > 0 ? { width, height } : null);
      }}
      onError={() => settle(null)}
      style={
        layout
          ? {
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: layout.image.width,
              height: layout.image.height,
              transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
            }
          : undefined
      }
    />
  );
  return (
    <div
      {...hooks.slot('canvas')}
      ref={canvasRef}
      style={
        layout
          ? { position: 'relative', width: layout.canvas.width, height: layout.canvas.height }
          : undefined
      }
    >
      {image}
      {request.status === 'loading' ? <MediaImageLoading /> : null}
    </div>
  );
}

function MediaImageLoading() {
  const strings = useText(commonStrings, mediaStrings);
  return (
    // The stage's status, which outlasts the image, reads the same words out.
    <div {...hooks.slot('loading')} aria-hidden="true">
      {strings.loading}
    </div>
  );
}

/** What stands in for an image that failed to load: why, and a way to request it again. */
function MediaImageError({ item, onRetry }: { item: MediaViewerItem; onRetry: () => void }) {
  const strings = useText(commonStrings, mediaStrings);
  return (
    <div {...hooks.slot('error')} role="alert">
      <Icon icon={getFileGlyph(item.type)} className={hooks.slotClass('fallback-icon')} />
      {strings.imageLoadFailed(fileNameText(item.name))}
      <Button className={hooks.slotClass('retry')} size="sm" onPress={onRetry}>
        {strings.retry}
      </Button>
    </div>
  );
}

/** What stands in for a file the viewer cannot draw and the caller does not render. */
function MediaFallback({ item }: { item: MediaViewerItem }) {
  const strings = useText(commonStrings, mediaStrings);
  return (
    <div {...hooks.slot('fallback')}>
      <Icon icon={getFileGlyph(item.type)} className={hooks.slotClass('fallback-icon')} />
      {strings.previewUnavailable}
    </div>
  );
}

/**
 * The stage: the previous button, the viewport with the image (or the caller's rendering of another
 * file, or a fallback) and the next button.
 */
export function MediaStage(props: MediaStageProps) {
  const { item, viewportRef, hasSiblings, request } = props;
  const strings = useText(commonStrings, mediaStrings);
  const isRtl = useLocale().direction === 'rtl';
  // Fitted to the room with no scrollbars: a zoomed image's scrollbars must not shrink the fit, or the
  // smaller image drops them, regrows and brings them back, frame after frame.
  const stage = useElementSize(viewportRef, { box: 'scrollbar-free' });
  const isImage = isImageItem(item);
  const custom = isImage ? null : props.renderItem?.(item);
  return (
    <div {...hooks.slot('stage', { kind: isImage ? 'image' : 'file', status: request.status })}>
      {hasSiblings ? (
        <Button
          className={hooks.slotClass('previous')}
          icon={isRtl ? ChevronRightGlyph : ChevronLeftGlyph}
          label={strings.previous}
          isDisabled={!props.onPrevious}
          focusableWhenDisabled
          onPress={props.onPrevious}
        />
      ) : null}
      <div
        {...hooks.slot('viewport')}
        ref={viewportRef}
        role="group"
        aria-label={strings.mediaStage(fileNameText(item.name))}
        tabIndex={0}
      >
        {isImage ? (
          // Keep the canvas per item. Only the image itself belongs to one request.
          <MediaImage
            key={toKeyIdentity(item.id)}
            item={item}
            zoom={props.zoom}
            rotation={props.rotation}
            stage={stage}
            request={request}
            viewportRef={viewportRef}
            onWheelStep={props.onWheelStep}
          />
        ) : isEmptyNode(custom) ? (
          <MediaFallback item={item} />
        ) : (
          // One boundary per item, so the caller's state for one file never carries to another.
          <div key={toKeyIdentity(item.id)} {...hooks.slot('content')}>
            {custom}
          </div>
        )}
      </div>
      <VisuallyHidden role="status">
        {isImage && request.status === 'loading' ? strings.loading : null}
      </VisuallyHidden>
      {hasSiblings ? (
        <Button
          className={hooks.slotClass('next')}
          icon={isRtl ? ChevronLeftGlyph : ChevronRightGlyph}
          label={strings.next}
          isDisabled={!props.onNext}
          focusableWhenDisabled
          onPress={props.onNext}
        />
      ) : null}
    </div>
  );
}
