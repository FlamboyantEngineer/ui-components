import { english } from '../locales/en/move.js';
import { defineStrings } from '../message-format.js';
/** Strings that say where an item landed after its Alt+Arrow keys moved it. */
export interface MoveStrings {
  /** Announces an item's new place in its list. */
  itemMoved: (name: string, position: number, count: number) => string;
  /**
   * Announces an item's new parent or column and its place there; `null` is the top level of a
   * tree.
   */
  itemMovedInto: (name: string, container: string | null, position: number) => string;
}

/** The module's text, with the message values each text function reads its arguments as. */
export const moveStrings = defineStrings<MoveStrings>(english, {
  itemMoved: (name, position, count) => ({ name, position, count }),
  itemMovedInto: (name, container, position) => ({
    name,
    container,
    position,
    hasContainer: container !== null,
  }),
});
