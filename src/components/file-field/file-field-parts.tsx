'use client';

import { type ReactNode, useId } from 'react';
import { DownloadGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import { useText } from '../../core/provider.js';
import { fieldStrings, mediaStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { getFileGlyph } from '../../utils/file-glyph.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { formatBytes } from '../../utils/format-bytes.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { FieldPreviousValue } from '../field/field.js';
import { Icon } from '../icon/icon.js';
import { Link } from '../link/link.js';
import type { FileFieldItem } from './file-field-changes.js';

export const fileFieldHooks = createHooks('file-field', [
  'upload',
  'download',
  'removed-files',
  'removed-label',
  'removed',
  'removed-icon',
  'removed-name',
  'removed-size',
]);

const hooks = fileFieldHooks;

/** A link that downloads a held file under its name. */
function FileDownloadLink({ item, href }: { item: FileFieldItem; href: string }) {
  const strings = useText(fieldStrings, mediaStrings);
  return (
    <Link
      className={hooks.slotClass('download')}
      href={href}
      download={item.name}
      // A browser ignores `download` for a file on another origin and navigates to it instead; a
      // new tab keeps the page. A file on the page's own origin still downloads.
      target="_blank"
      aria-label={strings.downloadFile(fileNameText(item.name))}
      isStandalone
    >
      <Icon icon={DownloadGlyph} />
    </Link>
  );
}

/**
 * A held file's actions: its download link, then the caller's. With neither it returns nothing, so
 * the upload draws no actions part.
 */
export function renderFileFieldActions(
  item: FileFieldItem,
  renderFileActions: ((file: FileFieldItem) => ReactNode) | undefined,
): ReactNode {
  const custom = renderFileActions?.(item);
  if (!item.downloadUrl && isEmptyNode(custom)) return null;
  return (
    <>
      {item.downloadUrl ? <FileDownloadLink item={item} href={item.downloadUrl} /> : null}
      {custom}
    </>
  );
}

/**
 * One removed committed file, laid out like a held file's row: its type glyph, its struck name with
 * the button that puts it back, its size and its download link when it has them. The link sits
 * beside the restore button, never inside it.
 */
function RemovedFile({
  item,
  isDisabled,
  onRestore,
}: {
  item: FileFieldItem;
  isDisabled: boolean;
  onRestore: () => void;
}) {
  const { locale } = useLocale();
  const name = fileNameText(item.name);
  return (
    <div {...hooks.slot('removed')}>
      <Icon icon={getFileGlyph(item.type)} className={hooks.slotClass('removed-icon')} />
      <FieldPreviousValue
        className={hooks.slotClass('removed-name')}
        restoreLabel={name}
        isDisabled={isDisabled}
        onRestore={onRestore}
      >
        <bdi>{name}</bdi>
      </FieldPreviousValue>
      {item.size === undefined ? null : (
        <span {...hooks.slot('removed-size')}>{formatBytes(item.size, locale)}</span>
      )}
      {item.downloadUrl ? <FileDownloadLink item={item} href={item.downloadUrl} /> : null}
    </div>
  );
}

/**
 * The committed files an edit removed, in a group below the held files, titled unless `hideLabel`, each with a button
 * that puts it back. Without removed files it renders nothing.
 */
export function RemovedFiles({
  removed,
  hideLabel,
  isDisabled,
  onRestore,
}: {
  removed: readonly FileFieldItem[];
  /** Names the group without showing its title. */
  hideLabel: boolean;
  /** The field is locked or full: removed files cannot go back. */
  isDisabled: boolean;
  onRestore: (item: FileFieldItem) => void;
}) {
  const strings = useText(fieldStrings, mediaStrings);
  const labelId = useId();
  if (removed.length === 0) return null;
  return (
    <div
      {...hooks.slot('removed-files', { hideLabel })}
      role="group"
      aria-labelledby={hideLabel ? undefined : labelId}
      aria-label={hideLabel ? strings.removedFiles : undefined}
    >
      {hideLabel ? null : (
        <span {...hooks.slot('removed-label')} id={labelId}>
          {strings.removedFiles}
        </span>
      )}
      {removed.map((item) => (
        <RemovedFile
          key={toKeyIdentity(item.id)}
          item={item}
          isDisabled={isDisabled}
          onRestore={() => onRestore(item)}
        />
      ))}
    </div>
  );
}
