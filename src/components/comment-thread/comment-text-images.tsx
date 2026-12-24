'use client';

// A comment's images as the reader sees them: at their size alone or in a row, at the text's
// height inside a sentence, and in the viewer on a press (specs/COMMENT-THREAD.md,
// UIC-COMMENT-THREAD-3.6).

import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { FallbackImage } from '../../utils/fallback-image.js';
import { untrustedImageProps } from '../../utils/safe-url.js';
import { Button } from '../button/button.js';
import type { CommentImages, CommentImageSegment } from '../comment-composer/comment-images.js';
import { MediaViewer, type MediaViewerItem } from '../media-viewer/media-viewer.js';
import { commentTextHooks as hooks } from './comment-text-hooks.js';
import type { ImageAtom } from './comment-text-tokens.js';

/** Where an image shows: on a line of images only (`block`), or inside text (`inline`). */
type CommentImagePlacement = 'block' | 'inline';

/** The text's images that load, in reading order, for the viewer to page through. */
interface CommentGallery {
  /** Opens the viewer on the image at `index` among the text's images. */
  open: (index: number) => void;
  /** The addresses that did not load, whose images show their descriptions instead. */
  brokenSrcs: ReadonlySet<string>;
  onFail: (src: string) => void;
}

const GalleryContext = createContext<CommentGallery | null>(null);

/** The viewer items of the images a comment names, where its host resolves them. */
function toGalleryItems(
  images: readonly CommentImageSegment[],
  resolve: CommentImages['resolve'],
  name: (alt: string) => string,
): (MediaViewerItem | null)[] {
  return images.map((image, index) => {
    const src = resolve(image.source);
    return src ? { id: index, src, name: image.alt || name(''), alt: image.alt } : null;
  });
}

/** Holds the viewer of a comment's images and lets each of them open it. */
export function CommentGalleryScope({
  images,
  resolve,
  children,
}: {
  images: readonly CommentImageSegment[];
  resolve: CommentImages['resolve'] | undefined;
  children: ReactNode;
}) {
  const strings = useText(commonStrings, contentStrings);
  const items = useMemo(
    () => (resolve ? toGalleryItems(images, resolve, strings.viewImage) : []),
    [images, resolve, strings],
  );
  const [brokenSrcs, setBrokenSrcs] = useState<ReadonlySet<string>>(new Set());
  const shown = useMemo(
    () =>
      items.filter((item): item is MediaViewerItem => item !== null && !brokenSrcs.has(item.src)),
    [items, brokenSrcs],
  );
  const [viewer, setViewer] = useState<{ key: Key; isOpen: boolean } | null>(null);
  const gallery = useMemo(
    (): CommentGallery => ({
      open: (index) => setViewer({ key: index, isOpen: true }),
      brokenSrcs,
      onFail: (src) => setBrokenSrcs((srcs) => new Set(srcs).add(src)),
    }),
    [brokenSrcs],
  );
  return (
    <GalleryContext value={gallery}>
      {children}
      {viewer && shown.length > 0 ? (
        <MediaViewer
          items={shown}
          selectedKey={viewer.key}
          isOpen={viewer.isOpen}
          onOpenChange={(isOpen) => setViewer({ ...viewer, isOpen })}
          onSelectionChange={(key) => setViewer({ key, isOpen: true })}
        />
      ) : null}
    </GalleryContext>
  );
}

/**
 * One image of a comment: the picture its host resolves, in a button that opens the viewer unless
 * it sits where controls do not nest (`isInteractive`), else its alt text, also once the picture
 * fails to load.
 */
export function CommentImage({
  image,
  index,
  placement,
  resolve,
  isInteractive = false,
}: {
  image: CommentImageSegment;
  /** Its place among the text's images. */
  index: number;
  placement: CommentImagePlacement;
  resolve: CommentImages['resolve'];
  isInteractive?: boolean | undefined;
}) {
  const strings = useText(commonStrings, contentStrings);
  const gallery = useContext(GalleryContext);
  const resolved = resolve(image.source) ?? null;
  const src = resolved !== null && gallery?.brokenSrcs.has(resolved) ? null : resolved;
  const data = {
    placement,
    size: placement === 'block' ? image.size : undefined,
    missing: src === null,
  };
  if (!src) {
    return <span {...hooks.slot('image', data)}>{image.alt || strings.imageMissing}</span>;
  }
  const picture = (alt: string) => (
    <FallbackImage
      {...hooks.slot('image-picture')}
      {...untrustedImageProps}
      src={src}
      alt={alt}
      fallback={alt}
      onFail={gallery?.onFail}
    />
  );
  return (
    <span {...hooks.slot('image', data)}>
      {isInteractive || !gallery ? (
        picture(image.alt)
      ) : (
        <Button
          className={hooks.slotClass('image-button')}
          variant="ghost"
          aria-label={strings.viewImage(image.alt)}
          onPress={() => gallery.open(index)}
        >
          {picture('')}
        </Button>
      )}
    </span>
  );
}

/** A line of images only: one image alone, or a row of them, publishing how many it holds. */
function CommentImageRow({ count, children }: { count: number; children: ReactNode }) {
  return <span {...hooks.slot('images', { count })}>{children}</span>;
}

/** A run of a comment's text as it renders: text, a mention or an image. */
type CommentTextPart<Mention> = string | Mention | ImageAtom;

export const isImageAtom = <Mention,>(part: CommentTextPart<Mention>): part is ImageAtom =>
  typeof part === 'object' && part !== null && 'kind' in part && part.kind === 'image';

/**
 * The text without its last line break and the spaces and tabs around it, read back from the end
 * so a long run of spaces costs its own length.
 */
function dropLineEnd(text: string): string {
  const skipSpaces = (from: number) => {
    let end = from;
    while (text[end - 1] === ' ' || text[end - 1] === '\t') end -= 1;
    return end;
  };
  const end = skipSpaces(text.length);
  return text.slice(0, text[end - 1] === '\n' ? skipSpaces(end - 1) : end);
}

/**
 * The parts of a comment's text with each line of images only gathered into one row, and the
 * line breaks around a row dropped, since the row starts and ends a line of its own.
 */
export function renderCommentParts<Mention>(
  parts: Iterable<CommentTextPart<Mention>>,
  render: {
    text: (text: string, key: string) => ReactNode;
    mention: (mention: Mention, key: string) => ReactNode;
    image: (image: ImageAtom, placement: CommentImagePlacement) => ReactNode;
  },
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let row: ImageAtom[] = [];
  // Text after a row loses the line break the row already ends.
  let afterRow = false;
  const flush = () => {
    if (row.length === 0) return;
    nodes.push(
      <CommentImageRow key={`row-${nodes.length}`} count={row.length}>
        {row.map((image) => render.image(image, 'block'))}
      </CommentImageRow>,
    );
    row = [];
    afterRow = true;
  };
  for (const part of parts) {
    if (isImageAtom(part) && part.row !== null) {
      // Text before a row loses the line break the row starts on.
      const last = nodes.at(-1);
      if (row.length === 0 && typeof last === 'string') nodes[nodes.length - 1] = dropLineEnd(last);
      row.push(part);
      continue;
    }
    if (typeof part === 'string' && row.length > 0 && part.trim() === '' && !part.includes('\n')) {
      // The spaces between the images of a row.
      continue;
    }
    flush();
    if (typeof part === 'string') {
      const text = afterRow ? part.replace(/^[ \t]*\n?/, '') : part;
      afterRow = false;
      if (text !== '') nodes.push(text);
    } else if (isImageAtom(part)) {
      afterRow = false;
      nodes.push(render.image(part, 'inline'));
    } else {
      afterRow = false;
      nodes.push(render.mention(part, `mention-${nodes.length}`));
    }
  }
  flush();
  return nodes.map((node, index) =>
    typeof node === 'string' ? render.text(node, `text-${index}`) : node,
  );
}
