'use client';

import { type RefObject, useEffect, useId, useRef, useState } from 'react';
import { ClipboardGlyph, DeleteGlyph, UploadGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { formatBytes } from '../../utils/format-bytes.js';
import { joinIds } from '../../utils/join-ids.js';
import { useAnnouncement } from '../../utils/use-announcement.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import { Button } from '../button/button.js';
import type { FieldControlProps } from '../field/field.js';
import { isFieldValueEqual } from '../field/field-value.js';
import {
  findImageFile,
  readClipboardImage,
  readSignatureImage,
  type SignatureImageProblem,
  signatureImageTypes,
} from './signature-image-file.js';
import type { ImageSignature } from './signature-path.js';
import { signaturePadHooks as hooks } from './signature-surface.js';

interface ImageIntakeOptions {
  /** The largest image file taken, in bytes. */
  maxSize: number;
  /** Whether the image mode shows; leaving it drops a file still being read and its message. */
  isActive: boolean;
  /** Whether the field takes changes; locking it drops a file still being read. */
  isEditable: boolean;
  /** The field's value: a different one, from the host or from a taken image, drops a pending file. */
  value: unknown;
  /** Called with an image read from an upload or a paste, or `null` when it is deleted. */
  onImage: (image: ImageSignature | null) => void;
}

/** The pad's image intake, shared by the image area's buttons and the field menu. */
export interface ImageIntake {
  /** Why the latest file was refused, or an empty text. */
  message: string;
  /** Mounts the hidden file input the chooser opens from. */
  chooserRef: RefObject<HTMLInputElement | null>;
  take: (file: Blob | null) => Promise<void>;
  /** Opens the file chooser. Called from a press or a menu action, so the browser allows it. */
  upload: () => void;
  /** Takes the system clipboard's first image. */
  paste: () => Promise<void>;
  /** Deletes the image, dropping any file still being read. */
  clear: () => void;
}

/**
 * Takes files as the signature image, the latest one winning. Each upload or paste owns its work
 * from the request, a paste from before its clipboard read, through decoding: one that settles after
 * another began, after the image was deleted, the mode left, the value replaced, the field locked or
 * the pad unmounted is dropped, its image and its message alike. A refused file leaves the value and
 * shows why.
 */
export function useImageIntake(options: ImageIntakeOptions): ImageIntake {
  const { maxSize, isActive, isEditable, value, onImage } = options;
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  const { locale } = useLocale();
  const latest = useRef(0);
  const chooserRef = useRef<HTMLInputElement>(null);
  const [message, announce] = useAnnouncement();
  const [wasActive, setWasActive] = useState(isActive);
  if (wasActive !== isActive) {
    setWasActive(isActive);
    if (!isActive) announce('');
  }
  // A host that rebuilds an equal value on each render replaces nothing.
  const heldValue = useEqualValue(value, isFieldValueEqual);
  useEffect(() => {
    latest.current += 1;
  }, [isActive, isEditable, heldValue]);
  useEffect(
    () => () => {
      latest.current += 1;
    },
    [],
  );
  const problems: Record<SignatureImageProblem, string> = {
    type: strings.signatureImageType,
    size: strings.signatureImageSize(formatBytes(maxSize, locale)),
    unreadable: strings.signatureImageUnreadable,
  };
  const begin = () => {
    latest.current += 1;
    return latest.current;
  };
  const read = async (ticket: number, file: Blob | null) => {
    if (ticket !== latest.current) return;
    const chooser = chooserRef.current;
    if (!file || !chooser) {
      announce(strings.signatureImageNoPaste);
      return;
    }
    const result = await readSignatureImage(file, { maxSize, owner: chooser });
    if (ticket !== latest.current) return;
    if ('image' in result) {
      announce('');
      onImage(result.image);
    } else announce(problems[result.problem]);
  };
  const take = (file: Blob | null) => read(begin(), file);
  return {
    message,
    chooserRef,
    take,
    upload: () => {
      const chooser = chooserRef.current;
      if (!chooser) return;
      // Without this, choosing the same file again fires no change.
      chooser.value = '';
      chooser.click();
    },
    paste: async () => {
      const ticket = begin();
      await read(ticket, await readClipboardImage(chooserRef.current));
    },
    clear() {
      latest.current += 1;
      announce('');
      onImage(null);
    },
  };
}

/**
 * The hidden file input of the image intake, mounted in every mode so the menu can open it. It is a
 * plain input: React Aria's `FileTrigger` expects a pressable child to open it, and this one is
 * opened by the menu and the Upload button through `upload`.
 */
export function SignatureImageChooser({ intake }: { intake: ImageIntake }) {
  const { chooserRef, take } = intake;
  return (
    <input
      ref={chooserRef}
      type="file"
      hidden
      accept={signatureImageTypes.join(',')}
      onChange={(event) => {
        const [file] = event.target.files ? Array.from(event.target.files) : [];
        if (file) void take(file);
      }}
    />
  );
}

interface SignatureImageAreaProps {
  control: FieldControlProps;
  /** The image shown, or `null` for an empty area. */
  image: ImageSignature | null;
  isEditable: boolean;
  intake: ImageIntake;
}

/**
 * The image mode's area: an image named by the field's label that shows the signature image (its
 * aspect ratio and transparency kept by the host stylesheet), or a hint while empty, then Upload
 * image, Paste image and Clear as icon buttons. A paste anywhere in it takes the clipboard's first image.
 */
export function SignatureImageArea(props: SignatureImageAreaProps) {
  const { control, image, isEditable, intake } = props;
  const { ref: controlRef, ...controlProps } = control;
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  const hintId = useId();
  return (
    <div
      {...hooks.slot('image')}
      onPaste={(event) => {
        if (!isEditable) return;
        event.preventDefault();
        void intake.take(findImageFile(event.clipboardData.files));
      }}
    >
      <div
        {...hooks.slot('image-surface', { empty: image === null })}
        ref={controlRef}
        id={controlProps.id}
        role="img"
        tabIndex={-1}
        aria-label={controlProps['aria-label']}
        aria-labelledby={controlProps['aria-labelledby']}
        aria-describedby={joinIds(image ? undefined : hintId, controlProps['aria-describedby'])}
        aria-invalid={controlProps['aria-invalid']}
      >
        {image ? (
          <img {...hooks.slot('image-preview')} src={image.src} alt="" draggable={false} />
        ) : (
          <span {...hooks.slot('image-hint')} id={hintId}>
            {strings.signatureImageEmpty}
          </span>
        )}
      </div>
      <div {...hooks.slot('actions')}>
        <Button
          size="sm"
          icon={UploadGlyph}
          label={strings.uploadSignatureImage}
          tooltip={strings.uploadSignatureImage}
          isDisabled={!isEditable}
          onPress={intake.upload}
        />
        <Button
          size="sm"
          icon={ClipboardGlyph}
          label={strings.pasteSignatureImage}
          tooltip={strings.pasteSignatureImage}
          isDisabled={!isEditable}
          onPress={intake.paste}
        />
        <Button
          size="sm"
          icon={DeleteGlyph}
          label={strings.clear}
          tooltip={strings.clear}
          isDisabled={!isEditable || image === null}
          focusableWhenDisabled={isEditable}
          onPress={intake.clear}
        />
      </div>
      <p {...hooks.slot('image-message')} role="status">
        {intake.message}
      </p>
    </div>
  );
}
