'use client';

// The signature pad's own entries in the shared field menu: Upload image, Paste image, Delete image
// and Undo stroke (specs/SIGNATURE-PAD.md, UIC-SIGNATURE-PAD-5).

import { ClipboardGlyph, DeleteGlyph, UndoGlyph, UploadGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import type { FieldMenuCommand, FieldState } from '../field/field.js';
import type { ImageIntake } from './signature-image.js';
import { type SignatureValue, withoutLastStroke } from './signature-path.js';

/** The signature pad's own menu actions, offered before the field's. */
export type SignaturePadAction = 'upload-image' | 'paste-image' | 'delete-image' | 'undo-stroke';

interface SignatureMenuOptions {
  state: FieldState<SignatureValue | null>;
  /** Whether the image mode is offered. */
  allowsImage: boolean;
  /** Whether the image mode shows. */
  isImageMode: boolean;
  intake: ImageIntake;
  /** Sets and commits the value, as the pad's own buttons do. */
  settle: (next: SignatureValue | null) => void;
}

export function useSignatureMenu({
  state: { value },
  intake,
  settle,
  allowsImage,
  isImageMode,
}: SignatureMenuOptions): FieldMenuCommand[] {
  const strings = useText(commonStrings, fieldStrings);
  const commands: FieldMenuCommand[] = [];
  if (allowsImage && isImageMode) {
    commands.push(
      {
        id: 'upload-image',
        label: strings.uploadSignatureImage,
        icon: UploadGlyph,
        run: intake.upload,
      },
      {
        id: 'paste-image',
        label: strings.pasteSignatureImage,
        icon: ClipboardGlyph,
        run: () => void intake.paste(),
      },
    );
  }
  if (value?.kind === 'image' && value.src !== '') {
    commands.push({
      id: 'delete-image',
      label: strings.deleteSignatureImage,
      icon: DeleteGlyph,
      run: intake.clear,
      replacesClear: true,
    });
  }
  if (value?.kind === 'drawn' && value.paths.length) {
    commands.push({
      id: 'undo-stroke',
      label: strings.undoStroke,
      icon: UndoGlyph,
      run: () => settle(withoutLastStroke(value)),
    });
  }
  return commands;
}
