'use client';

import { memo, type ReactNode, useCallback, useEffect, useState } from 'react';
import { CloseGlyph, DragHandleGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import { FallbackImage } from '../../utils/fallback-image.js';
import { getFileGlyph } from '../../utils/file-glyph.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { formatBytes } from '../../utils/format-bytes.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useLatest } from '../../utils/use-latest.js';
import type { RemovalFocus } from '../../utils/use-removal-focus.js';
import { Button } from '../button/button.js';
import { Icon } from '../icon/icon.js';
import { InlineError } from '../inline-error/inline-error.js';
import { ProgressBar } from '../progress-bar/progress-bar.js';
import { type FileReorder, useFileRowDrag } from './file-upload-reorder.js';

/** How a listed file differs from a list the owner compares against: `added` by an edit. */
export type FileUploadChange = 'added';

/** A file the upload lists. The host performs the upload and reports its progress and error. */
export interface FileUploadItem {
  /** Unique among the listed files. */
  id: Key;
  name: string;
  /** In bytes. */
  size?: number | undefined;
  /** Percent uploaded, from 0 to 100, while the host uploads the file. */
  progress?: number | undefined;
  /** Why the upload failed. */
  error?: string | undefined;
  /** The chosen file: an image shows as a thumbnail, and a form submits it under the upload's `name`. */
  file?: File | undefined;
  /** A thumbnail for a file that has no `file` here, such as one uploaded earlier. */
  previewUrl?: string | undefined;
  /** The MIME type, for a file that has no `file` here; it picks the glyph of a file without a thumbnail. */
  type?: string | undefined;
  /** Marks a file an edit added to a list the owner compares against. */
  change?: FileUploadChange | undefined;
}

/** What each listed file draws besides its name, size, progress and error. */
interface FileUploadRowOptions {
  locale: string;
  onRemove: ((id: Key) => void) | undefined;
  removalFocus: RemovalFocus;
  /** The files' reordering, which draws a drag handle on each; `null` while they do not reorder. */
  reorder: FileReorder | null;
  /** Disables the remove buttons and the drag handles. */
  isDisabled: boolean;
  renderFileActions: ((file: FileUploadItem) => ReactNode) | undefined;
  renderFilePreview: ((file: FileUploadItem) => ReactNode) | undefined;
}

interface FileUploadFilesProps extends FileUploadRowOptions {
  /** Names the list by what it holds; `labelledBy` wins. */
  label: string;
  /** The id of the element that names the list, such as its field's label. */
  labelledBy?: string | undefined;
  /** The list's id: a read-only field's control, which its label points at. */
  id?: string | undefined;
  files: readonly FileUploadItem[];
}

/** Where a listed file stands, from its progress and error. */
type FileUploadStatus = 'selected' | 'uploading' | 'complete' | 'error';

export const fileUploadHooks = createHooks('file-upload', [
  'dropzone',
  'icon',
  'label',
  'description',
  'browse',
  'rejections',
  'error',
  'files',
  'file',
  'file-handle',
  'file-preview',
  'file-media',
  'file-icon',
  'file-name',
  'file-size',
  'file-progress',
  'file-error',
  'file-actions',
  'file-remove',
]);

const hooks = fileUploadHooks;

/** A listed file's status: failed, uploading, uploaded or only chosen. */
function getFileUploadStatus({ progress, error }: FileUploadItem): FileUploadStatus {
  if (error) return 'error';
  if (progress === undefined) return 'selected';
  return progress >= 100 ? 'complete' : 'uploading';
}

/**
 * A temporary URL for an image file, created after commit and revoked when the file changes or the
 * row goes. Creating it during render would leak one for every render React discards.
 */
function useImageUrl(file: File | undefined): string | undefined {
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    if (!file?.type.startsWith('image/') || typeof URL.createObjectURL !== 'function') {
      return undefined;
    }
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- An object URL is a resource that only an effect can release, so it is made after commit.
    setImage({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return image && image.file === file ? image.url : undefined;
}

/**
 * The caller's preview, else the thumbnail of an image file, else the glyph of the file's type. All
 * of them sit beside the file's name, so the built-in ones are decorative.
 */
function FilePreview({
  item,
  renderFilePreview,
}: {
  item: FileUploadItem;
  renderFilePreview: FileUploadRowOptions['renderFilePreview'];
}) {
  const url = useImageUrl(item.file) ?? item.previewUrl;
  const custom = renderFilePreview?.(item);
  if (!isEmptyNode(custom)) return <div {...hooks.slot('file-media')}>{custom}</div>;
  const glyph = (
    <Icon
      icon={getFileGlyph(item.type ?? item.file?.type)}
      className={hooks.slotClass('file-icon')}
    />
  );
  if (!url) return glyph;
  // Decoded only near the view and off the main thread; one the browser cannot decode shows the glyph.
  return (
    <FallbackImage
      {...hooks.slot('file-preview')}
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      fallback={glyph}
    />
  );
}

/** One listed file, memoized: a file's progress report draws its own row alone. */
const FileRow = /* @__PURE__ */ memo(function FileRow(
  props: FileUploadRowOptions & { item: FileUploadItem },
) {
  const strings = useText(commonStrings, fieldStrings);
  const { item, locale, onRemove, removalFocus, reorder, isDisabled, renderFileActions } = props;
  const status = getFileUploadStatus(item);
  const actions = renderFileActions?.(item);
  const name = fileNameText(item.name);
  const drag = useFileRowDrag({ id: item.id, name, reorder });
  const { ref, props: rowProps, handleProps, isDragging, dropPosition } = drag;
  const data = { status, change: item.change, dragging: isDragging, dropPosition };
  return (
    <li ref={ref} {...rowProps} {...hooks.slot('file', data)}>
      {reorder ? (
        <Button
          className={hooks.slotClass('file-handle')}
          icon={DragHandleGlyph}
          label={strings.moveFile(name)}
          size="sm"
          isDisabled={isDisabled}
          {...handleProps}
        />
      ) : null}
      <FilePreview item={item} renderFilePreview={props.renderFilePreview} />
      <bdi {...hooks.slot('file-name')}>{name}</bdi>
      {item.size === undefined ? null : (
        <span {...hooks.slot('file-size')}>{formatBytes(item.size, locale)}</span>
      )}
      {status === 'uploading' ? (
        <ProgressBar
          className={hooks.slotClass('file-progress')}
          aria-label={name}
          value={item.progress}
          size="sm"
        />
      ) : null}
      {item.error ? (
        <InlineError className={hooks.slotClass('file-error')}>{item.error}</InlineError>
      ) : null}
      {isEmptyNode(actions) ? null : <span {...hooks.slot('file-actions')}>{actions}</span>}
      {onRemove ? (
        <Button
          className={hooks.slotClass('file-remove')}
          icon={CloseGlyph}
          label={strings.removeItem(name)}
          size="sm"
          isDisabled={isDisabled}
          ref={(button) => removalFocus.register(item.id, button)}
          onPress={() => {
            removalFocus.willRemove(item.id);
            onRemove(item.id);
          }}
        />
      ) : null}
    </li>
  );
});

/** The listed files, each with its drag handle, preview, size, upload progress or error, actions and remove button. */
export function FileUploadFiles({
  label,
  labelledBy,
  id,
  files,
  onRemove,
  ...options
}: FileUploadFilesProps) {
  const latestRemove = useLatest(onRemove);
  const remove = useCallback((key: Key) => latestRemove.current?.(key), [latestRemove]);
  return (
    <ul
      {...hooks.slot('files')}
      id={id}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
    >
      {files.map((item) => (
        <FileRow
          key={toKeyIdentity(item.id)}
          item={item}
          {...options}
          onRemove={onRemove && remove}
        />
      ))}
    </ul>
  );
}
