import type { ReactNode } from 'react';
import type { Key } from '../../core/props.js';
import type { IconSource } from '../icon/icon.js';

/** Writes one value; the view passes the new values on, or keeps them in a save-mode draft. */
export type SettingsSetValue<V extends object> = <K extends keyof V>(key: K, value: V[K]) => void;

/** What a setting's `render` callback receives. */
export interface SettingRenderProps<V extends object> {
  setting: SettingsItem<V>;
  /** The id the row's label points to; give it to a control that takes an id. */
  id: string;
  values: V;
  setValue: SettingsSetValue<V>;
}

/** One setting: its words, which a search matches, and the host's control. */
export interface SettingsItem<V extends object> {
  /** Unique among all settings of the view. */
  id: string;
  label: string;
  /** Supporting text under the label. */
  description?: string | undefined;
  /** More words a search matches. */
  keywords?: readonly string[] | undefined;
  /** The heading this setting is gathered under on its page. */
  group?: string | undefined;
  /** Puts the control under the label, across the row. */
  wide?: boolean | undefined;
  /** Draws the host's control. */
  render: (props: SettingRenderProps<V>) => ReactNode;
}

/** What a section's `renderPage` callback receives. */
export interface SettingsPageRenderProps<V extends object> {
  section: SettingsSection<V>;
  values: V;
  setValue: SettingsSetValue<V>;
  /** Draws one of the section's settings as its default row. */
  renderSetting: (id: string) => ReactNode;
}

/** A section of the tree: a page of settings, nested sections, or both. */
export interface SettingsSection<V extends object> {
  /** Unique in the whole tree. */
  id: Key;
  label: string;
  /** An imported icon component or rendered element before the label in the tree. */
  icon?: IconSource;
  /** Groups top-level sections under one heading row in the tree. */
  category?: string | undefined;
  /** Supporting text under the page title. */
  description?: string | undefined;
  settings?: readonly SettingsItem<V>[] | undefined;
  children?: readonly SettingsSection<V>[] | undefined;
  /** Draws the page below its header instead of the default rows. */
  renderPage?: ((props: SettingsPageRenderProps<V>) => ReactNode) | undefined;
}
