'use client';

import { RestoreGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import { useText } from '../../core/provider.js';
import { fieldStrings } from '../../core/strings/index.js';
import { Button, type ButtonProps } from '../button/button.js';

export type FieldRestoreButtonProps = ButtonProps & {
  icon?: never;
  preventFocusOnPress?: never;
  /** What the button restores, a field or a value; it is named `Restore <label>`. */
  label: string;
};

const hooks = createHooks('field-restore-button');

/**
 * The icon button that puts a committed value back. Pressing it with a pointer leaves focus on the
 * control being edited.
 */
export function FieldRestoreButton({ label, className, ...rest }: FieldRestoreButtonProps) {
  const strings = useText(fieldStrings);
  const button = rest.href === undefined ? { ...rest, preventFocusOnPress: true } : rest;
  return (
    <Button
      {...button}
      {...hooks.root({ className, props: rest })}
      icon={RestoreGlyph}
      label={strings.restoreValue(label)}
    />
  );
}
