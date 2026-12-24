'use client';

import { Button } from '../components/button/button.js';
import { Icon } from '../components/icon/icon.js';
import { Link } from '../components/link/link.js';
import { DownloadGlyph } from '../core/glyphs.js';
import { useText } from '../core/provider.js';
import { mediaStrings } from '../core/strings/index.js';
import { fileNameText } from './file-name-text.js';

interface DownloadLinkProps {
  className: string;
  href: string;
  /** The file's name as given: the download's name, and the control's accessible name. */
  name: string;
  /** Hands the download to the host, from a button in place of the link. */
  onDownload?: (() => void) | undefined;
}

/** Downloads a file under its name: a link, or a button when the host downloads. */
export function DownloadLink({ className, href, name, onDownload }: DownloadLinkProps) {
  const label = useText(mediaStrings).downloadFile(fileNameText(name));
  if (onDownload) {
    return (
      <Button
        className={className}
        icon={DownloadGlyph}
        label={label}
        size="sm"
        onPress={onDownload}
      />
    );
  }
  return (
    <Link
      className={className}
      href={href}
      download={name}
      // Browsers ignore `download` for a file on another origin and follow the link instead; a new
      // tab keeps the page. A file on the page's own origin still downloads.
      target="_blank"
      aria-label={label}
      isStandalone
    >
      <Icon icon={DownloadGlyph} />
    </Link>
  );
}
