'use client';

import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { attachmentStrings, contentStrings } from '../../core/strings/index.js';
import { type FocusTarget, isFocusLost, resolveFocusTarget } from '../../utils/focus-target.js';
import { requireDefined } from '../../utils/require-defined.js';
import { focusWithRetry } from '../../utils/use-focus-request.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useRemovalFocus } from '../../utils/use-removal-focus.js';
import { MediaViewer, type MediaViewerItem } from '../media-viewer/media-viewer.js';
import { AttachmentFile } from './attachment.js';
import { AttachmentRemovalContext } from './attachment-context.js';
import {
  type AttachmentData,
  getAttachmentImage,
  resolveAttachmentStatus,
  toAttachmentUrl,
} from './attachment-model.js';

/** An element to focus: a ref, or a function asked for the element when focus moves. */
export type AttachmentFocusTarget = FocusTarget;

export interface AttachmentListProps
  extends
    RefProps<HTMLUListElement>,
    BaseProps,
    Pick<AriaLabellingProps, 'aria-label' | 'aria-labelledby'> {
  /** The attachments, in the order they show. */
  attachments: readonly AttachmentData[];
  /** Shows a remove button on each attachment, which calls this with the attachment's id. */
  onRemove?: ((id: string) => void) | undefined;
  /** Shows a Retry button on each failed upload, which calls this with the attachment's id. */
  onRetry?: ((id: string) => void) | undefined;
  /**
   * Makes each complete attachment's Download in the list and viewer a button that calls this with the attachment's id,
   * for a host that fetches and saves the file itself; without it Download is a link.
   */
  onDownload?: ((id: string) => void) | undefined;
  /** Where focus goes once the reader removes the last attachment, such as the composer's input. */
  finalFocus?: AttachmentFocusTarget | undefined;
}

/** The image the media viewer shows: its key, its place in the gallery and whether the viewer is open. */
interface ViewerState {
  key: Key;
  index: number;
  isOpen: boolean;
}

/**
 * The viewer session once the gallery changed: the same while its image is listed; on the image now
 * at its place, else the last image, while its image left; ended once no image is listed.
 */
function followGallery(
  viewer: ViewerState | null,
  gallery: readonly MediaViewerItem[],
): ViewerState | null {
  if (!viewer) return null;
  const index = gallery.findIndex((item) => item.id === viewer.key);
  if (index === viewer.index) return viewer;
  if (index >= 0) return { ...viewer, index };
  if (gallery.length === 0) return null;
  const at = Math.min(viewer.index, gallery.length - 1);
  return { ...viewer, key: requireDefined(gallery[at]).id, index: at };
}

/**
 * When an open viewer's session ends because its images left and the focus fell to the page,
 * focuses the list's first control, else `finalFocus`.
 */
function useSessionEndFocus(
  isOpen: boolean,
  listRef: RefObject<HTMLUListElement | null>,
  finalFocus: FocusTarget | undefined,
) {
  const wasOpen = useRef(false);
  const owner = useRef<Document | null>(null);
  const stop = useRef(() => {});
  useLayoutEffect(() => () => stop.current(), []);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list) owner.current = list.ownerDocument;
    const ended = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    if (!ended || !owner.current || !isFocusLost(owner.current)) return;
    // The page outside the viewer can stay inert for a moment, so the focus is retried.
    stop.current();
    stop.current = focusWithRetry(
      () =>
        listRef.current?.querySelector<HTMLElement>('button, a[href]') ??
        resolveFocusTarget(finalFocus),
    );
  });
}

const hooks = createHooks('attachment-list', ['item']);

/** Forget a failed preview once the host removes the file or replaces its thumbnail. */
function useGallery(attachments: readonly AttachmentData[]) {
  const [failed, setFailed] = useState(() => new Map<string, string>());
  const broken = new Map<string, string>();
  const gallery: MediaViewerItem[] = [];
  const indexOf = new Map<Key, number>();
  for (const attachment of attachments) {
    const image = getAttachmentImage(attachment);
    if (!image) continue;
    const { id, name } = attachment;
    if (failed.get(id) === image) {
      broken.set(id, image);
      continue;
    }
    const url = toAttachmentUrl(attachment.url);
    indexOf.set(id, gallery.length);
    gallery.push({
      id,
      name,
      src: url ?? image,
      thumbnailUrl: image,
      downloadUrl: resolveAttachmentStatus(attachment) === 'complete' ? url : undefined,
    });
  }
  if (broken.size !== failed.size) setFailed(broken);
  const thumbnailFor = (id: string) => {
    const index = indexOf.get(id);
    return {
      src: index === undefined ? undefined : gallery[index]?.thumbnailUrl,
      onError: (src: string) => setFailed((current) => new Map(current).set(id, src)),
    };
  };
  return { gallery, indexOf, thumbnailFor };
}

/**
 * A labelled list of attachments, in their order: images show as thumbnails that open the library's
 * `MediaViewer` on that image, with the list's other images to page through, and other files as
 * chips. Removing an attachment keeps the focus in the list, else sends it to `finalFocus`. An
 * empty list renders nothing.
 */
export function AttachmentList({
  ref,
  attachments,
  onRemove,
  onRetry,
  onDownload,
  finalFocus,
  className,
  id,
  ...rest
}: AttachmentListProps) {
  const strings = useText(attachmentStrings, contentStrings);
  const removal = useRemovalFocus(attachments, finalFocus);
  const [stored, setViewer] = useState<ViewerState | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const rootRefs = useMergedRefs(listRef, ref);
  const { gallery, indexOf, thumbnailFor } = useGallery(attachments);
  const viewer = followGallery(stored, gallery);
  if (viewer !== stored) setViewer(viewer);
  useSessionEndFocus(viewer?.isOpen ?? false, listRef, finalFocus);
  if (attachments.length === 0) return null;
  const labelledBy = rest['aria-labelledby'];
  return (
    <AttachmentRemovalContext value={removal}>
      <ul
        ref={rootRefs}
        {...hooks.root({ className, props: rest })}
        id={id}
        aria-label={
          labelledBy ? rest['aria-label'] : (rest['aria-label'] ?? strings.attachmentList)
        }
        aria-labelledby={labelledBy}
      >
        {attachments.map((attachment) => (
          <li key={attachment.id} {...hooks.slot('item')}>
            <AttachmentFile
              {...attachment}
              thumbnail={thumbnailFor(attachment.id)}
              onRemove={onRemove && (() => onRemove(attachment.id))}
              onRetry={onRetry && (() => onRetry(attachment.id))}
              onDownload={onDownload && (() => onDownload(attachment.id))}
              onPreview={
                indexOf.has(attachment.id)
                  ? () =>
                      setViewer({
                        key: attachment.id,
                        index: requireDefined(indexOf.get(attachment.id)),
                        isOpen: true,
                      })
                  : undefined
              }
            />
          </li>
        ))}
      </ul>
      {viewer ? (
        <MediaViewer
          items={gallery}
          onDownload={onDownload && ((key) => onDownload(String(key)))}
          selectedKey={viewer.key}
          isOpen={viewer.isOpen}
          onOpenChange={(isOpen) => setViewer({ ...viewer, isOpen })}
          onSelectionChange={(key) =>
            setViewer({ key, index: indexOf.get(key) ?? viewer.index, isOpen: true })
          }
        />
      ) : null}
    </AttachmentRemovalContext>
  );
}
