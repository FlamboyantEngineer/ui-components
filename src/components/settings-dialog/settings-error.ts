// A Save's refusal for one section (specs/SETTINGS-DIALOG.md, UIC-SETTINGS-DIALOG-4.3): server-safe,
// so a host's save handler can make one anywhere.

import type { Key } from '../../core/props.js';

/** An error that refuses a Save for one section: the dialog shows its message on that page. */
export type SettingsError = Error & { readonly section: Key };

/** The error an `onSave` throws or rejects with to refuse a Save for `section`. */
export function createSettingsError(section: Key, message: string): SettingsError {
  return Object.assign(new Error(message), { name: 'SettingsError', section });
}

/** Whether a Save's rejection is a refusal made by `createSettingsError`. */
export function isSettingsError(value: unknown): value is SettingsError {
  return (
    value instanceof Error &&
    value.name === 'SettingsError' &&
    'section' in value &&
    (typeof value.section === 'string' || typeof value.section === 'number')
  );
}
