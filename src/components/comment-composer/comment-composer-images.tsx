'use client';

// The composer's images: settling stored uploads into the draft, and the add image button
// (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-3).

import { useCallback, useEffect, useRef, useState } from 'react';
import { ImageGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { Button } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { commentComposerHooks as hooks } from './comment-composer-hooks.js';
import {
  cancelImageUpload,
  listPendingImageIds,
  type SettledDraft,
  settlePendingImages,
  subscribeImageUploads,
} from './comment-image-uploads.js';
import { type CommentImages, holdsPendingImage } from './comment-images.js';
import type { CommentImageInsert } from './comment-mentions.js';

/** Puts images into the field. */
export type InsertImages = (inserts: readonly CommentImageInsert[]) => void;

/** What a draft belongs to: its key, or the setter of the storage that holds it. */
type DraftOwnerKey = string | ((text: string) => void) | undefined;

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
 * Lets go of the uploads a draft no longer names (UIC-COMMENT-COMPOSER-3.3). A deleted image can
 * come back with Undo, so its upload lasts until the draft is cleared (`releaseUploads`), belongs to
 * another owner, or the composer goes. An upload the draft still names outlives the composer.
 */
export function useUploadRelease(draft: string, owner: DraftOwnerKey) {
  const named = useRef({ ids: new Set<string>(), draft: '' });
  useEffect(() => {
    const held = { ids: new Set<string>(), draft: '' };
    named.current = held;
    return () => {
      const kept = new Set(listPendingImageIds(held.draft));
      for (const id of held.ids) if (!kept.has(id)) cancelImageUpload(id);
    };
  }, [owner]);
  useEffect(() => {
    named.current.draft = draft;
    for (const id of listPendingImageIds(draft)) named.current.ids.add(id);
  }, [draft, owner]);
  return useCallback(() => {
    for (const id of named.current.ids) cancelImageUpload(id);
    named.current.ids.clear();
  }, []);
}

/**
 * The composer's way into the field. The field sets `insertRef.current` once its editor exists, and
 * images added before then, while the plain stand-in still shows, go in at that moment.
 */
function createImageQueue() {
  const queued: CommentImageInsert[] = [];
  let insertNow: InsertImages | null = null;
  return {
    insertRef: {
      get current() {
        return insertNow;
      },
      set current(insert: InsertImages | null) {
        insertNow = insert;
        if (insert && queued.length > 0) insert(queued.splice(0));
      },
    },
    insertImages: (inserts: readonly CommentImageInsert[]) => {
      if (insertNow) insertNow(inserts);
      else queued.push(...inserts);
    },
  };
}

/**
 * Puts images into the draft they were asked for. An answer that comes once the composer shows
 * another draft, or takes no edits, is dropped.
 */
function useDraftInsert(now: {
  draftVisit: object;
  isDisabled: boolean;
  insertImages: InsertImages;
}) {
  const latest = useLatest(now);
  return (visit: object, inserts: readonly CommentImageInsert[]) => {
    const { draftVisit, isDisabled, insertImages } = latest.current;
    if (inserts.length > 0 && draftVisit === visit && !isDisabled) insertImages(inserts);
  };
}

/**
 * Adds images at the caret (UIC-COMMENT-COMPOSER-3.2): opens the file chooser, or with the host's
 * `choose`, a menu of uploading an image and choosing one the host stores.
 */
export function AddImageButton({
  images,
  insertImages,
  draftVisit,
  isDisabled,
}: {
  images: CommentImages;
  insertImages: InsertImages;
  /** Changes when the composer shows another draft: another owner's, or the next after a send. */
  draftVisit: object;
  isDisabled: boolean;
}) {
  const strings = useText(commonStrings, contentStrings);
  const chooserRef = useRef<HTMLInputElement>(null);
  const [chooserKey, setChooserKey] = useState(0);
  const insertInto = useDraftInsert({ draftVisit, isDisabled, insertImages });
  const chooserVisit = useRef<object | null>(null);
  const openChooser = () => {
    chooserVisit.current = draftVisit;
    chooserRef.current?.click();
  };
  const chooseStored = async () => {
    try {
      insertInto(draftVisit, (await images.choose?.()) ?? []);
    } catch {
      // The host's own picker reports its failures; nothing goes in.
    }
  };
  return (
    <>
      {images.choose ? (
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
            if (key === 'choose') void chooseStored();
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
          insertInto(
            chooserVisit.current ?? draftVisit,
            files.map((file) => ({ file })),
          );
          chooserVisit.current = null;
        }}
      />
    </>
  );
}

/**
 * The composer's way to take images: where the field puts its insert, the way in front of it that
 * waits for the field, and how many files the last insertion refused, shown until the next edit.
 */
export function useComposerImages(draft: string) {
  const [queue] = useState(createImageQueue);
  const [refusedCount, setRefusedCount] = useStateFor(draft, 0);
  return { ...queue, refusedCount, setRefusedCount };
}
