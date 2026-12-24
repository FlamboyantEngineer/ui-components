'use client';

import { type RefObject, useLayoutEffect, useRef } from 'react';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { attachmentStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { DownloadLink } from '../../utils/download-link.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { isFocusLost } from '../../utils/focus-target.js';
import { getOwnerDocument } from '../../utils/owner-window.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { InlineError } from '../inline-error/inline-error.js';
import { AttachmentFrame, type AttachmentFrameProps } from './attachment-frame.js';
import {
  type AttachmentData,
  type AttachmentStatus,
  getAttachmentGlyph,
  getAttachmentImage,
  getAttachmentKind,
  getImageSize,
  resolveAttachmentStatus,
  toAttachmentUrl,
} from './attachment-model.js';
import {
  AttachmentChip,
  attachmentHooks as hooks,
  AttachmentProgress,
  AttachmentRemove,
  AttachmentThumbnail,
  useThumbnail,
} from './attachment-parts.js';

export type { AttachmentData, AttachmentKind, AttachmentStatus } from './attachment-model.js';

/** The attachment's data, with the commands its owner offers. `id` is the attachment's, not the element's. */
export interface AttachmentFileProps
  extends RefProps<HTMLDivElement>, Omit<BaseProps, 'id'>, AttachmentData {
  /** Shows a remove button, as for a file attached in the composer. */
  onRemove?: (() => void) | undefined;
  /** Shows a Retry button with a failed upload's error. */
  onRetry?: (() => void) | undefined;
  /** Makes an image's thumbnail a button that opens a preview, such as a media viewer. */
  onPreview?: (() => void) | undefined;
  /**
   * Makes Download a button that calls this, for a host that fetches and saves the file itself;
   * without it Download is a link.
   */
  onDownload?: (() => void) | undefined;
}

/** A data attachment drawn whole, or with `children` and no `name`, one composed from parts. */
export type AttachmentProps = AttachmentFileProps | AttachmentFrameProps;

/**
 * After a Retry press, once the error (and its Retry button) has left and the focus left with it,
 * focuses the attachment's remove button, else the attachment itself. Returns the press recorder.
 */
function useRetryFocus(
  status: AttachmentStatus,
  rootRef: RefObject<HTMLDivElement | null>,
  removeRef: RefObject<HTMLElement | null>,
) {
  const retried = useRef(false);
  useLayoutEffect(() => {
    if (!retried.current || status === 'error') return;
    retried.current = false;
    const root = rootRef.current;
    if (!isFocusLost(getOwnerDocument(root))) return;
    (removeRef.current ?? root)?.focus();
  }, [status, rootRef, removeRef]);
  return () => {
    retried.current = true;
  };
}

function isFileAttachment(props: AttachmentProps): props is AttachmentFileProps {
  return props.name !== undefined;
}

/**
 * One attachment: an image's thumbnail (a preview button with `onPreview`), or a chip with the
 * file's type glyph, name and size; the upload's progress, or its error with Retry; a download
 * link once complete; and a remove button for the composer. Its kind, status and display are hooks.
 */
export function Attachment(props: AttachmentProps) {
  const file = isFileAttachment(props);
  const thumbnail = useThumbnail(file ? getAttachmentImage(props) : undefined);
  return file ? (
    <AttachmentFile {...props} thumbnail={thumbnail} />
  ) : (
    <AttachmentFrame {...props} />
  );
}

/** A list owns its thumbnails so the file chips and gallery always agree. */
export function AttachmentFile({
  ref,
  id,
  name,
  mediaType,
  size,
  url,
  thumbnail,
  width,
  height,
  status: givenStatus,
  progress,
  error,
  onRemove,
  onRetry,
  onPreview,
  onDownload,
  className,
  ...rest
}: AttachmentFileProps & { thumbnail: ReturnType<typeof useThumbnail> }) {
  const strings = useText(attachmentStrings);
  const { locale } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const rootRefs = useMergedRefs(rootRef, ref);
  const removeRef = useRef<HTMLElement>(null);
  const shownName = fileNameText(name);
  const kind = getAttachmentKind(mediaType, name);
  const status = resolveAttachmentStatus({ status: givenStatus, error });
  const recordRetry = useRetryFocus(status, rootRef, removeRef);
  const download = status === 'complete' ? toAttachmentUrl(url) : undefined;
  const display = thumbnail.src ? 'thumbnail' : 'chip';
  return (
    <div
      {...hooks.root({ className, props: rest, data: { kind, status, display } })}
      ref={rootRefs}
      // Focusable by script only, for the focus to land on after Retry when no control is left.
      tabIndex={-1}
    >
      {thumbnail.src ? (
        <AttachmentThumbnail
          src={thumbnail.src}
          name={shownName}
          size={getImageSize({ width, height })}
          onPreview={onPreview}
          onError={thumbnail.onError}
        />
      ) : (
        <AttachmentChip
          glyph={getAttachmentGlyph(kind, mediaType)}
          name={shownName}
          size={size}
          locale={locale}
        />
      )}
      {status === 'uploading' ? <AttachmentProgress name={shownName} progress={progress} /> : null}
      {status === 'error' ? (
        <InlineError
          className={hooks.slotClass('error')}
          onRetry={
            onRetry &&
            (() => {
              recordRetry();
              onRetry();
            })
          }
        >
          {error ?? strings.attachmentFailed(shownName)}
        </InlineError>
      ) : null}
      {download ? (
        <DownloadLink
          className={hooks.slotClass('download')}
          href={download}
          name={name}
          onDownload={onDownload}
        />
      ) : null}
      {onRemove ? (
        <AttachmentRemove id={id} name={shownName} buttonRef={removeRef} onRemove={onRemove} />
      ) : null}
    </div>
  );
}

export type {
  AttachmentActionProps,
  AttachmentActionsProps,
  AttachmentContentProps,
  AttachmentDescriptionProps,
  AttachmentFrameProps,
  AttachmentGroupProps,
  AttachmentMediaProps,
  AttachmentMediaVariant,
  AttachmentSize,
  AttachmentTitleProps,
} from './attachment-frame.js';
export {
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from './attachment-frame.js';
export type { AttachmentFocusTarget, AttachmentListProps } from './attachment-list.js';
export { AttachmentList } from './attachment-list.js';
