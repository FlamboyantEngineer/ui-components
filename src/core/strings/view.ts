import { english } from '../locales/en/view.js';
import { defineStrings } from '../message-format.js';
/** Strings of inline value editors and settings views. */
export interface ViewStrings {
  /** Names the button that turns a value into its editor, from the value's label. */
  editValue: (label: string) => string;
  /** Shown when saving a value failed without a message of its own. */
  saveFailed: string;
  /** Names a settings view or dialog that has no name of its own. */
  settings: string;
  /** Labels a settings view's search box. */
  searchSettings: string;
  /** Says no setting matches the query. */
  noSettingsMatch: (query: string) => string;
  /** Separates the sections of a search result's path (`›`); spaces surround it. */
  settingsPathSeparator: string;
}

/** The module's text, with the message values each text function reads its arguments as. */
export const viewStrings = defineStrings<ViewStrings>(english, {
  editValue: (label) => ({ label }),
  noSettingsMatch: (query) => ({ query }),
});
