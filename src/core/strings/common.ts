import { english } from '../locales/en/common.js';
import { defineStrings, toSelectKey } from '../message-format.js';
import type { PresenceStatus } from '../props.js';
/** The formatted parts of a segmented progress bar's value text. */
interface SegmentProgressText {
  /** Completed units. */
  completed: string;
  /** All units. */
  total: string;
  /** Completed units as a percentage of all units. */
  percent: string;
  /** The label of the unit under way, when there is one. */
  current?: string | undefined;
}

/** Strings shared by actions, navigation, overlays, collections and people. */
export interface CommonStrings {
  close: string;
  dismiss: string;
  confirm: string;
  /** Acknowledges an alert. */
  ok: string;
  /** Shown when an action fails without a message of its own. */
  actionFailed: string;
  more: string;
  /** Names the menu half of a split button. */
  moreOptions: string;
  /** Default accessible name of a context menu. */
  contextMenu: string;
  /** Default accessible name of a command palette. */
  commandPalette: string;
  /** Names and hints the search field of a command palette. */
  searchCommands: string;
  loading: string;
  clear: string;
  help: string;
  expand: string;
  collapse: string;
  /** A tree's context menu command that expands every branch. */
  expandAll: string;
  /** A tree's context menu command that collapses every branch. */
  collapseAll: string;
  /** Describes a tree row its owner marks as new. */
  treeItemNew: string;
  /** Names a card's expand and collapse control, with the card's title after it. */
  details: string;
  search: string;
  noResults: string;
  previous: string;
  next: string;
  copy: string;
  /** Announces that a copy reached the clipboard. */
  copied: string;
  /** Announces that a copy did not reach the clipboard. */
  copyFailed: string;
  resize: string;
  /** Names the search box that narrows a table's rows. */
  filterRows: string;
  /** Names a table's row actions column. */
  rowActions: string;
  scrollVertically: string;
  scrollHorizontally: string;
  add: string;
  refresh: string;
  edit: string;
  delete: string;
  save: string;
  saving: string;
  cancel: string;
  zoom: string;
  zoomLevel: string;
  zoomIn: string;
  zoomOut: string;
  resetZoom: string;
  /** Names the button that opens a zoom control's preset menu. */
  zoomPresets: string;
  scrollBackward: string;
  scrollForward: string;
  /** Names the menu button that holds the items of a row that do not fit. */
  moreItems: (count: number) => string;
  /** Names the button that adds a tab. */
  addTab: string;
  /** Closes the other removable tabs in a list. */
  closeOtherTabs: string;
  /** Closes all removable tabs in a list. */
  closeAllTabs: string;
  /** Names the toolbar of a docked panel's pane launchers, from the panel's label. */
  panelPanes: (panel: string) => string;
  /** Names the button that collapses a docked panel to its launchers, from the panel's label. */
  collapsePanel: (panel: string) => string;
  /** Names the button that expands a collapsed docked panel, from the panel's label. */
  expandPanel: (panel: string) => string;
  /** Names the separator that resizes a docked panel, from the panel's label. */
  resizePanel: (panel: string) => string;
  /** Names the button at a docked panel's foot that opens the signed-in person's menu. */
  userMenuFor: (name: string) => string;
  /** Names the signed-in person's menu. */
  userActions: string;
  /** Labels the row that picks a light, dark or system appearance. */
  appearance: string;
  /** Names the group of appearance mode buttons. */
  appearanceModes: string;
  /** Names one appearance mode button. */
  appearanceMode: (mode: 'light' | 'dark' | 'system') => string;
  /** One appearance mode in a word, as its button's tooltip shows it. */
  appearanceModeName: (mode: 'light' | 'dark' | 'system') => string;
  /** Makes a copy of an item beside it, such as a tab. */
  duplicate: string;
  /** Moves an item one place in a direction, such as a tab along its list. */
  moveItem: (direction: 'left' | 'right' | 'up' | 'down') => string;
  /** Moves a tab into a new view on one side of its own. */
  splitView: (direction: 'left' | 'right' | 'down') => string;
  /** Moves a tab to the view before or after its own. */
  moveToView: (direction: 'previous' | 'next') => string;
  /** Names one of several views' tab lists, from the views' label. */
  viewOfViews: (label: string, index: number, count: number) => string;
  /** Tells a reader that a link opens in a new tab or window. */
  opensInNewTab: string;
  /** Names a collection's selected count (`3 selected`). */
  selectedCount: (count: number) => string;
  /** Names a button that opens a menu of the places beside one, from its name. */
  placesBeside: (name: string) => string;
  /** Names a button that removes a listed item, from the item's name. */
  removeItem: (name: string) => string;
  itemCount: (count: number) => string;
  /** Counts a list's items and its selected ones together (`12 items, 3 selected`). */
  itemsAndSelected: (total: number, selected: number) => string;
  /** Accessible name of a labelled item with a count (`Open, 3`), from the label and the shown count. */
  labelWithCount: (label: string, count: string) => string;
  /** Stands in for a person or group whose name is blank. */
  unnamed: string;
  /** Accessible name of a person shown with a status (`Maria Santos, Away`). */
  nameWithStatus: (name: string, status: string) => string;
  /** The label of a presence state on its own (`Away`). */
  presenceStatus: (status: PresenceStatus) => string;
  /** Accessible name of an overflow count, with the names it hides when known. */
  morePeople: (count: number, names: readonly string[]) => string;
  /**
   * Spoken name of a keyboard key or modifier (`↑` → `Up Arrow`, `Command`); other keys are read as
   * written.
   */
  shortcutKeyName: (key: string) => string;
  /** Joins the readable chords of a key sequence, one step at a time (`G, then I`). */
  shortcutThen: (previous: string, next: string) => string;
  retry: string;
  loadMore: string;
  /** A load-more label followed by the count still to load (`Load more (12 remaining)`). */
  loadMoreWithRemaining: (label: string, count: number) => string;
  /** A load-more label followed by the collection it loads, for its accessible name. */
  loadMoreOf: (label: string, items: string) => string;
  countOrMore: (count: number) => string;
  /** The count of entries hidden behind an overflow control (`+3`). */
  overflowCount: (count: number) => string;
  /** A range of two values already formatted, when no localized range format applies. */
  valueRange: (start: string, end: string) => string;
  /**
   * Items read as one list in the message's language: `and` (`A, B, and C`), `or` (`A, B, or C`)
   * or `unit` (`A, B, C`, for readings that are not a sentence).
   */
  itemList: (items: readonly string[], type?: 'and' | 'or' | 'unit') => string;
  /** What stands between the two ends of a range drawn as separate elements (` – `). */
  rangeSeparator: string;
  /** The punctuation that follows a label before its value (`:`). */
  labelColon: string;
  /** A step counter such as `2 of 5`. */
  stepOfTotal: (current: number, total: number) => string;
  /** A segmented progress bar's visible value (`1/7 · 14%`), from its formatted parts. */
  segmentCount: (progress: SegmentProgressText) => string;
  /** A segmented progress bar's spoken value, naming the unit under way when there is one. */
  segmentProgress: (progress: SegmentProgressText) => string;
  /** A total beside the parts it sums, from the formatted total (`30 total`). */
  totalCount: (total: string) => string;
  /** Names the mark of a group holding a value that overrides an inherited one. */
  containsOverrides: string;
  /** Introduces the value a property row inherits when it sets none of its own. */
  inheritedValue: string;
  /** Names the button of a property row that drops its own value for the inherited one. */
  resetToInherited: string;
  /** Names a search box that filters a panel, from the panel's label. */
  filterLabel: (label: string) => string;
  /** The message of a filter no property matches, from the trimmed query. */
  noPropertyMatches: (query: string) => string;
  clearFilter: string;
  /** The name of one side of a box, such as a margin. */
  boxSide: (side: 'top' | 'right' | 'bottom' | 'left') => string;
  /** The name of one flow-relative side of a box, which follows the writing direction. */
  logicalBoxSide: (side: 'block-start' | 'block-end' | 'inline-start' | 'inline-end') => string;
  /**
   * The toggle that links a box's sides, so one edit sets all four (`all`) or an opposite pair:
   * top and bottom (`vertical`), left and right (`horizontal`), or the block or inline start and end.
   */
  linkSides: (group: 'all' | 'vertical' | 'horizontal' | 'block' | 'inline') => string;
  /** Titles the question asked before leaving unsaved changes. */
  unsavedChanges: string;
  /** Asks to save unsaved changes before leaving. */
  saveBeforeLeaving: string;
  /** Asks to leave unsaved changes that cannot be saved from here. */
  discardBeforeLeaving: string;
  /** Throws unsaved changes away. */
  discard: string;
  /** Keeps the reader where they are, with their changes. */
  stay: string;
  /** Names a group of actions. */
  actions: string;
  /** The button that collapses a navigation rail to icons, or expands it again. */
  toggleNavigation: (isCollapsed: boolean) => string;
  /** Names the handle that resizes a navigation rail. */
  resizeNavigation: string;
  /** Returns to the previous step of a multi-step task. */
  back: string;
  /** Completes the last step of a multi-step task. */
  finish: string;
  /** Passes over an optional step. */
  skip: string;
  /** Marks a step or entry the reader may leave out. */
  optional: string;
  /** Default accessible name of a list of steps. */
  steps: string;
  /** Read after a settled step's label (`Upload, Completed`). */
  stepStatus: (status: 'complete' | 'error' | 'skipped') => string;
  /** Announced while a tour step gets its target ready. */
  tourStepPreparing: string;
  /** Shown when a tour step could not get its target ready. */
  tourStepFailed: string;
}

const spokenKeys = new Map<string, string>([
  ['↑', 'up'],
  ['↓', 'down'],
  ['←', 'left'],
  ['→', 'right'],
  ['.', 'period'],
  [',', 'comma'],
  ['\\', 'backslash'],
  ['+', 'plus'],
  [' ', 'space'],
  ['Control', 'control'],
  ['Option', 'option'],
  ['Alt', 'alt'],
  ['Shift', 'shift'],
  ['Command', 'command'],
  ['Meta', 'meta'],
]);

/** The module's text, with the message values each text function reads its arguments as. */
export const commonStrings = defineStrings<CommonStrings>(english, {
  moreItems: (count) => ({ count }),
  panelPanes: (panel) => ({ panel }),
  collapsePanel: (panel) => ({ panel }),
  expandPanel: (panel) => ({ panel }),
  resizePanel: (panel) => ({ panel }),
  userMenuFor: (name) => ({ name }),
  appearanceMode: (mode) => ({ mode }),
  appearanceModeName: (mode) => ({ mode }),
  moveItem: (direction) => ({ direction }),
  splitView: (direction) => ({ direction }),
  moveToView: (direction) => ({ direction }),
  viewOfViews: (label, index, count) => ({ label, index, count }),
  selectedCount: (count) => ({ count }),
  placesBeside: (name) => ({ name }),
  removeItem: (name) => ({ name }),
  itemCount: (count) => ({ count }),
  itemsAndSelected: (total, selected) => ({ total, selected }),
  labelWithCount: (label, count) => ({ label, count }),
  nameWithStatus: (name, status) => ({ name, status }),
  presenceStatus: (status) => ({ status }),
  morePeople: (count, names) => ({
    count,
    names: { items: names, type: 'unit' },
    hasNames: names.length > 0,
  }),
  shortcutKeyName: (key) => ({ key: spokenKeys.get(key) ?? 'other', name: key }),
  shortcutThen: (previous, next) => ({ previous, next }),
  loadMoreWithRemaining: (label, count) => ({ label, count }),
  loadMoreOf: (label, items) => ({ label, items }),
  countOrMore: (count) => ({ count }),
  overflowCount: (count) => ({ count }),
  valueRange: (start, end) => ({ start, end }),
  itemList: (items, type = 'and') => ({ items: { items, type } }),
  stepOfTotal: (current, total) => ({ current, total }),
  segmentCount: (progress) => ({ ...progress }),
  segmentProgress: (progress) => ({ ...progress, hasCurrent: progress.current !== undefined }),
  totalCount: (total) => ({ total }),
  filterLabel: (label) => ({ label }),
  noPropertyMatches: (query) => ({ query }),
  boxSide: (side) => ({ side }),
  logicalBoxSide: (side) => ({ side: toSelectKey(side) }),
  linkSides: (group) => ({ group }),
  toggleNavigation: (isCollapsed) => ({ isCollapsed }),
  stepStatus: (status) => ({ status }),
});
