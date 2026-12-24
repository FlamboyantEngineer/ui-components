'use client';

import { type KeyboardEvent, type ReactNode, type RefObject, useCallback, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { OpenStateProps } from '../../core/events.js';
import { mergeClassNames } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useLocale } from '../../primitives/index.js';
import { containsComposed } from '../../utils/composed-focus.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { containsFocus, isFocused } from '../../utils/focus-target.js';
import { isElement, isNode, nodeOf } from '../../utils/is-element.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useRetainedKey } from '../../utils/use-retained-key.js';
import { Dialog } from '../dialog/dialog.js';
import { resolveMediaKey } from './media-layout.js';
import { MediaStage } from './media-stage.js';
import {
  isImageItem,
  MediaHeaderActions,
  MediaThumbnails,
  mediaViewerHooks as hooks,
  type MediaViewerItem,
} from './media-viewer-parts.js';
import { useImageRequest } from './use-image-request.js';
import { useMediaView } from './use-media-view.js';

export type { MediaViewerItem } from './media-viewer-parts.js';

export interface MediaViewerProps extends RefProps<HTMLDivElement>, BaseProps, OpenStateProps {
  /** The files to page through, in order. */
  items: readonly MediaViewerItem[];
  /** The item shown, controlled. */
  selectedKey?: Key | undefined;
  /** The item shown first, uncontrolled. Defaults to the first item. */
  defaultSelectedKey?: Key | undefined;
  /** Called with the item moved to. */
  onSelectionChange?: ((key: Key) => void) | undefined;
  /** Handles Download for the shown item with a `downloadUrl`, replacing the link with a button. */
  onDownload?: ((key: Key) => void) | undefined;
  /**
   * Renders a file that is not an image, such as a PDF in the library's `PdfViewer`. Each item gets
   * a rendering of its own: moving to another item starts the caller's state afresh.
   */
  renderItem?: ((item: MediaViewerItem) => ReactNode) | undefined;
  /**
   * Called when the shown image fails to load, for example to give the item a fresh `src`; the
   * viewer shows the failure with a Retry button meanwhile.
   */
  onImageError?: ((item: MediaViewerItem) => void) | undefined;
  /**
   * The image's zoom in percent of its fit, controlled. Moving to another item from the viewer
   * asks for `defaultZoom` through `onZoomChange`.
   */
  zoom?: number | undefined;
  /** The zoom each image starts at, uncontrolled, in percent of its fit. Defaults to `100`. */
  defaultZoom?: number | undefined;
  /** Called with each zoom the reader asks for, from the zoom control, the keys or the wheel. */
  onZoomChange?: ((zoom: number) => void) | undefined;
  /**
   * The wheel over the stage, and a touchpad pinch, step the zoom through its levels instead of
   * scrolling, keeping the point under the pointer in place.
   */
  zoomsOnWheel?: boolean | undefined;
  /** Adds a reset button to the zoom control that returns to `defaultZoom`. */
  showZoomReset?: boolean | undefined;
}

/** Whether the arrow keys scroll the image: focus is in the viewport and the image is wider. */
function isPanning(viewport: HTMLElement | null, target: EventTarget): boolean {
  return (
    viewport !== null &&
    isNode(target) &&
    viewport.contains(target) &&
    viewport.scrollWidth > viewport.clientWidth
  );
}

/** A rendered document keeps its keys while it has focus, including native scrolling. */
function isInPreviewDocument(viewport: HTMLElement | null, target: EventTarget): boolean {
  return (
    viewport !== null && isElement(target) && viewport.contains(target.closest('[role="document"]'))
  );
}

/**
 * Before the shown item changes: focus inside the caller's rendering of it, which the next item
 * replaces, moves to the viewport, so it stays in the viewer.
 */
function keepFocusInViewport(viewport: HTMLElement | null) {
  if (!viewport) return;
  if (!isFocused(viewport) && containsFocus(viewport)) viewport.focus();
}

/** Navigation remains available while image controls are disabled. */
function useMediaKeys(
  viewportRef: RefObject<HTMLElement | null>,
  move: (offset: 1 | -1) => void,
  step: ((direction: 1 | -1) => void) | undefined,
) {
  const { direction } = useLocale();
  return (event: KeyboardEvent) => {
    // React also hands over the keys of a dialog or popover opened from the shown file.
    if (!containsComposed(event.currentTarget, nodeOf(event.target))) return;
    if (isInPreviewDocument(viewportRef.current, event.target)) return;
    const panning = isPanning(viewportRef.current, event.target);
    const command = resolveMediaKey(event.nativeEvent, direction, panning);
    if (!command) return;
    event.preventDefault();
    if (command === 'previous' || command === 'next') move(command === 'next' ? 1 : -1);
    else step?.(command === 'zoom-in' ? 1 : -1);
  };
}

interface MediaViewerDialogProps extends Omit<
  MediaViewerProps,
  'selectedKey' | 'defaultSelectedKey' | 'onSelectionChange'
> {
  item: MediaViewerItem;
  index: number;
  setKey: (key: Key) => void;
}

/** The open viewer around one shown item: its modal, header, stage and thumbnails. */
function MediaViewerDialog({
  items,
  item,
  index,
  setKey,
  onDownload,
  renderItem,
  onImageError,
  zoom,
  defaultZoom = 100,
  onZoomChange,
  zoomsOnWheel = false,
  showZoomReset = false,
  ...modal
}: MediaViewerDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const setDialog = useMergedRefs(dialogRef, modal.ref);
  const viewportRef = useRef<HTMLDivElement>(null);
  const request = useImageRequest(item, Boolean(modal.isOpen), onImageError);
  const view = useMediaView({ itemKey: item.id, zoom, defaultZoom, onZoomChange });
  const isImageReady = isImageItem(item) && request.status === 'loaded';
  const show = (key: Key) => {
    keepFocusInViewport(viewportRef.current);
    if (!Object.is(key, item.id)) view.leave();
    setKey(key);
  };
  const latestShow = useLatest(show);
  const onSelect = useCallback((key: Key) => latestShow.current(key), [latestShow]);
  const move = (offset: 1 | -1) => {
    const target = items[index + offset];
    if (target) show(target.id);
  };
  const onKeyDown = useMediaKeys(viewportRef, move, isImageReady ? view.step : undefined);
  return (
    <Dialog
      isOutsideDismissDisabled
      {...modal}
      ref={setDialog}
      className={mergeClassNames(hooks.className, modal.className)}
      title={<bdi>{fileNameText(item.name)}</bdi>}
      description={item.caption}
      size="full"
      bodyLayout="column"
      showCloseButton
      initialFocus={viewportRef}
      onKeyDown={onKeyDown}
      headerActions={
        <MediaHeaderActions
          item={item}
          onDownload={onDownload}
          dialogRef={dialogRef}
          refreshFocusRef={request.status === 'loading' && request.natural ? viewportRef : null}
          isImageReady={isImageReady}
          position={index + 1}
          count={items.length}
          zoom={view.zoom}
          resetZoom={showZoomReset ? defaultZoom : undefined}
          onZoomChange={view.setZoom}
          onRotate={view.rotate}
        />
      }
      footerContent={
        items.length > 1 && <MediaThumbnails items={items} current={item.id} onSelect={onSelect} />
      }
    >
      <MediaStage
        item={item}
        zoom={view.zoom}
        rotation={view.rotation}
        onWheelStep={zoomsOnWheel ? view.step : undefined}
        viewportRef={viewportRef}
        hasSiblings={items.length > 1}
        onPrevious={index > 0 ? () => move(-1) : undefined}
        onNext={index < items.length - 1 ? () => move(1) : undefined}
        renderItem={renderItem}
        request={request}
      />
    </Dialog>
  );
}

/**
 * A lightbox over the page, on the library's `Dialog`: it shows one file of a set at a time with its
 * name and caption, moves to the previous and next file from buttons, a thumbnail strip and the
 * arrow keys, and zooms (`ZoomControl`, `+` and `-`), turns and scrolls images. Other files, such as
 * PDFs, render through `renderItem`. Each file with a download URL offers a Download link. Escape
 * closes it. While `items` is empty it renders nothing but keeps its open state.
 */
export function MediaViewer({
  items,
  selectedKey,
  defaultSelectedKey,
  onSelectionChange,
  isOpen,
  defaultOpen,
  onOpenChange,
  ...rest
}: MediaViewerProps) {
  // The viewer, not its modal, holds the open state, so a list that empties for a while (and
  // unmounts the modal) neither forgets a close nor applies `defaultOpen` again.
  const [open, setOpen] = useControllableState(isOpen, Boolean(defaultOpen), onOpenChange);
  const [key, setKey] = useControllableState<Key | undefined>(
    selectedKey,
    defaultSelectedKey ?? items[0]?.id,
    (next) => {
      if (next !== undefined) onSelectionChange?.(next);
    },
  );
  const isItem = (id: Key) => items.some((entry) => Object.is(entry.id, id));
  // With no selected item among the items, the item shown first stays shown while it is there.
  const shownKey = useRetainedKey(key, isItem, items[0]?.id);
  const index = Math.max(
    0,
    items.findIndex((entry) => Object.is(entry.id, shownKey)),
  );
  const item = items[index];
  if (!item) return null;
  return (
    <MediaViewerDialog
      {...rest}
      items={items}
      item={item}
      index={index}
      setKey={setKey}
      isOpen={open}
      onOpenChange={setOpen}
    />
  );
}
