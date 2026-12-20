'use client';

// The composer's images: settling stored uploads into the draft, and the add image button
// (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-3).

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ImageGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { Button } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { commentComposerHooks as hooks } from './comment-composer-hooks.js';
import {
  type SettledDraft,
  settlePendingImages,
  subscribeImageUploads,
} from './comment-image-uploads.js';
import { type CommentImages, holdsPendingImage } from './comment-images.js';
import type { CommentImageInsert } from './comment-mentions.js';

/** Puts images into the field. */
type InsertImages = (inserts: readonly CommentImageInsert[]) => void;

/**
 * Writes each upload the host stored into the draft with its source, in place of the pending one,
 * whether or not the field is drawn; and draws the composer again as uploads move on, so submit
 * waits for them (UIC-COMMENT-COMPOSER-3.3). Answers with the draft as it would submit.
 */
export function useStoredImages(draft: string, setDraft: (text: string) => void): SettledDraft {
  const latest = useLatest({ draft, setDraft });
  const [, redraw] = useState(0);
  const holdsUpload = holdsPendingImage(draft);
  useEffect(() => {
    if (!holdsUpload) return undefined;
    const settle = () => {
      const settled = settlePendingImages(latest.current.draft);
      if (settled.text !== latest.current.draft) latest.current.setDraft(settled.text);
      redraw((count) => count + 1);
    };
    settle();
    return subscribeImageUploads(settle);
  }, [holdsUpload, latest]);
  // An image still uploading, or whose upload failed, holds the draft back.
  return settlePendingImages(draft);
}

/**
 * The add image button's way into the field. Images chosen while the plain stand-in still shows
 * wait until the field it hands over to can take them.
 */
function useImageQueue(insertRef: RefObject<InsertImages | null>) {
  const queued = useRef<CommentImageInsert[]>([]);
  useLayoutEffect(() => {
    if (queued.current.length === 0 || !insertRef.current) return;
    const inserts = queued.current;
    queued.current = [];
    insertRef.current(inserts);
  });
  const [, wake] = useState(0);
  return useRef<InsertImages>((inserts) => {
    if (insertRef.current) insertRef.current(inserts);
    else {
      queued.current.push(...inserts);
      wake((count) => count + 1);
    }
  });
}

/**
 * Adds images at the caret (UIC-COMMENT-COMPOSER-3.2): opens the file chooser, or with the host's
 * `choose`, a menu of uploading an image and choosing one the host stores.
 */
export function AddImageButton({
  images,
  insertRef,
  isDisabled,
}: {
  images: CommentImages;
  insertRef: RefObject<InsertImages | null>;
  isDisabled: boolean;
}) {
  const strings = useText(commonStrings, contentStrings);
  const chooserRef = useRef<HTMLInputElement>(null);
  const [chooserKey, setChooserKey] = useState(0);
  const { choose } = images;
  const openChooser = () => chooserRef.current?.click();
  const chooseStored = () => {
    void choose?.().then(
      (chosen) => {
        if (chosen && chosen.length > 0) insertRef.current?.(chosen);
      },
      // The host's own picker reports its failures; nothing goes in.
      () => undefined,
    );
  };
  return (
    <>
      {choose ? (
        <DropdownMenu
          label={strings.addImage}
          icon={ImageGlyph}
          iconOnly
          size="sm"
          variant="ghost"
          tooltip={strings.addImage}
          isDisabled={isDisabled}
          className={hooks.slotClass('add-image')}
          items={[
            { id: 'upload', label: strings.uploadImage },
            { id: 'choose', label: strings.chooseImage },
          ]}
          onAction={(key) => {
            if (key === 'upload') openChooser();
            if (key === 'choose') chooseStored();
          }}
        />
      ) : (
        <Button
          size="sm"
          variant="ghost"
          icon={ImageGlyph}
          label={strings.addImage}
          tooltip={strings.addImage}
          isDisabled={isDisabled}
          className={hooks.slotClass('add-image')}
          onPress={openChooser}
        />
      )}
      <input
        key={chooserKey}
        ref={chooserRef}
        type="file"
        accept={images.accept}
        multiple
        hidden
        disabled={isDisabled}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          // A fresh chooser each time, so choosing the same file again still reports it.
          setChooserKey((key) => key + 1);
          if (files.length > 0) insertRef.current?.(files.map((file) => ({ file })));
        }}
      />
    </>
  );
}

/**
 * The composer's way to take images: the field's insert, the add image button's queue in front of
 * it, and how many files the last insertion refused, shown until the next edit.
 */
export function useComposerImages(draft: string) {
  const insertRef = useRef<InsertImages | null>(null);
  const [refusedCount, setRefusedCount] = useStateFor(draft, 0);
  const queueRef = useImageQueue(insertRef);
  return { insertRef, queueRef, refusedCount, setRefusedCount };
}
