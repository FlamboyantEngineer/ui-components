# Settings Dialog

`SettingsDialog` shows an application's settings in a dialog: a tree of sections, which may nest, under a search box on one side, and the chosen section's page on the other. `SettingsView` is the same tree, search and pages without the dialog, for a settings page or pane. The host describes its settings as data: a tree of sections, each holding settings with a label, an optional description and keywords, and a `render` callback that draws the host's own control. A page lays its settings out as label and control rows by default ([Property Panel](PROPERTY-PANEL.md) rows), and a section may draw its own page instead. Because every setting is described up front, a search finds settings on every page, also on pages the reader never opened. The host owns the values: controls read them and write them through the view, which passes every write on at once or, in a dialog with `applyMode="save"`, keeps a draft until Save.

## UIC-SETTINGS-DIALOG-1 - Sections and pages

### UIC-SETTINGS-DIALOG-1.1 - Structure

`SettingsView` shall render a `ui-settings-view` element, named by the caller's `aria-label` or `aria-labelledby`, else by the provider's `settings` string, holding in order a search box (`ui-settings-view__search`), a navigation landmark (`ui-settings-view__nav`) holding a [Tree](TREE.md) of the `sections` (`ui-settings-view__tree`), both named as the view is, and the page (`ui-settings-view__page`). A section (`SettingsSection`) has an `id` unique in the tree, a `label`, and optionally an `icon` drawn before the label in the tree, a `description`, `settings`, `children` (nested sections) and a `renderPage` callback. A top-level section may name a `category`: the tree groups top-level sections under one heading row per category, in the order of the category's first section, with uncategorized sections first.

Implementation: `src/components/settings-dialog/settings-view.tsx`, `src/components/settings-dialog/settings-nav.tsx`
Verification: `src/components/settings-dialog/settings-view.test.tsx`, `e2e/settings-dialog.spec.ts`

### UIC-SETTINGS-DIALOG-1.2 - Current section

The section whose page shows is `currentKey` (controlled) or `defaultCurrentKey` (uncontrolled), reported through `onCurrentKeyChange`; without either the first section with a page is current. A section has a page when it has `settings` or `renderPage`. Activating a tree row makes its section current; a section without a page stands for its first descendant with a page, which becomes current instead. The current row carries the tree's current mark (`aria-current`), and every branch above it is expanded, also when the host selects it. Branches start expanded, those of sections that load later too, and the reader may collapse them. Each page is its own: opening another section, or starting or ending a search, shows it from its top, and page components that two sections share keep nothing of the page before.

Implementation: `src/components/settings-dialog/settings-view.tsx`, `src/components/settings-dialog/settings-tree.ts`, `src/components/settings-dialog/use-settings-branches.ts`
Verification: `src/components/settings-dialog/settings-view.test.tsx`, `e2e/settings-dialog.spec.ts`

### UIC-SETTINGS-DIALOG-1.3 - Default page

A page shall start with a header (`ui-settings-view__page-header`) holding the section's label as a heading (`ui-settings-view__page-title`) and its `description` (`ui-settings-view__page-description`) when given, then lay out its settings as [Property Panel](PROPERTY-PANEL.md) rows: each setting is a property row with its `label`, its `description` and the control its `render` callback returns, and a `wide` setting puts its control under its label across the row. Settings that name a `group` are gathered under one property group per group name, headed by that name, in the order of each group's first setting, after the settings without a group. Each setting's row publishes `data-setting` with its `id`.

Implementation: `src/components/settings-dialog/settings-page.tsx`
Verification: `src/components/settings-dialog/settings-page.test.tsx`, `e2e/settings-dialog.spec.ts`

### UIC-SETTINGS-DIALOG-1.4 - Custom page

A section with `renderPage` shall draw what the callback returns below the page header instead of the default rows. The callback receives the section, the values and `setValue` ([UIC-SETTINGS-DIALOG-3.1](#uic-settings-dialog-31---values)), and `renderSetting(id)`, which draws one of the section's settings as its default row, so a custom layout can mix its own content with standard rows. The section's `settings` still take part in searching.

Implementation: `src/components/settings-dialog/settings-page.tsx`
Verification: `src/components/settings-dialog/settings-page.test.tsx`, `e2e/settings-dialog.spec.ts`

## UIC-SETTINGS-DIALOG-2 - Searching

### UIC-SETTINGS-DIALOG-2.1 - Query

The search box shall be a [Search Field](SEARCH-FIELD.md) labelled by the provider's `searchSettings` string, holding the query (`query` controlled or `defaultQuery` uncontrolled, reported through `onQueryChange`). A setting matches when the text of its section's path (the labels from the top-level section down), its group, its label, its description and its keywords holds every term of the query, as [Text Match](TEXT-MATCH.md) splits and compares them. A blank query matches nothing and shows the current page. Enter in the box never submits a form around the view.

Implementation: `src/components/settings-dialog/settings-search.ts`, `src/components/settings-dialog/settings-view.tsx`
Verification: `src/components/settings-dialog/settings-search.test.ts`, `src/components/settings-dialog/settings-view.test.tsx`

### UIC-SETTINGS-DIALOG-2.2 - Results

While the query is not blank, the page area shall list every matching setting of every section, in tree order, instead of the current page (`ui-settings-view__results`, a group named by the provider's `searchResults` string around a property scope of the query). The matches of one section and group sit under a property group headed by the section's path and the group's name, joined by the provider's path separator, and each is the setting's default row with its live control, so the reader can change a setting from the results. Matched words are marked. The tree keeps only the sections with matches and the branches above them, expanded, and is left out while nothing matches. Activating a tree row empties the query and opens that section's page. A query nothing matches shows the caller's `emptyState`, else the provider's `noSettingsMatch` string with a button (the provider's `clearSearch` string) that empties the query and focuses the search box, inside a `role="status"` region that the results have from the start, so a screen reader reads it.

Implementation: `src/components/settings-dialog/settings-results.tsx`, `src/components/settings-dialog/settings-search.ts`
Verification: `src/components/settings-dialog/settings-view.test.tsx`, `e2e/settings-dialog.spec.ts`

## UIC-SETTINGS-DIALOG-3 - Values

### UIC-SETTINGS-DIALOG-3.1 - Values

The view shall pass `values` to every `render` and `renderPage` callback, with `setValue(key, value)`, which calls `onValuesChange` with a copy of the values holding the new value for that key and the key itself. A write builds on the newest values: a control that writes several keys in one event keeps them all, and one that writes long after it was drawn (after an upload or a check) keeps what changed in the meantime. A write the host refuses is not part of the next one. A `render` callback also receives the setting and an `id` that the setting's row label points to (`<label for>`), for a control that takes an id; a control that does not names itself.

Implementation: `src/components/settings-dialog/settings-view.tsx`, `src/components/settings-dialog/settings-page.tsx`
Verification: `src/components/settings-dialog/settings-page.test.tsx`

## UIC-SETTINGS-DIALOG-4 - Dialog

### UIC-SETTINGS-DIALOG-4.1 - Dialog

`SettingsDialog` shall render a [Dialog](DIALOG.md) (`ui-settings-dialog`) titled by `title`, else by the provider's `settings` string, at `size` (`xl` by default) with a column body holding a `SettingsView` of the same sections, values, current section and query props. Its open state follows `isOpen`, `defaultOpen` and `onOpenChange`; the host opens it, as from a menu item or a button. With `applyMode="immediate"` (the default) it has a close button and no footer, and every `setValue` reaches `onValuesChange` at once.

Implementation: `src/components/settings-dialog/settings-dialog.tsx`
Verification: `src/components/settings-dialog/settings-dialog.test.tsx`, `e2e/settings-dialog.spec.ts`

### UIC-SETTINGS-DIALOG-4.2 - Save mode

With `applyMode="save"` the dialog shall keep a draft of the values, starting from `values` each time it opens, however it closed before (a host that sets `isOpen` to `false` drops the draft and its question too): controls read and write the draft, and `onValuesChange` is not called. The footer holds Cancel and Save (the provider's `save` string); Save is enabled while the draft differs from `values` and calls `onSave` with the draft, then closes; a returned promise keeps Save pending and a rejection keeps the dialog open with its error. The controls stay live while Save is pending: when the draft changed since it was sent, the dialog stays open with the new changes unsaved, and a save that settles after its opening was discarded leaves a later opening alone. The root publishes `data-dirty` while the draft differs. The dialog has no close button in this mode. Cancel (the provider's `cancel` string) and Escape close a clean dialog at once; with a dirty draft they ask first, in an alert dialog (the provider's `unsavedChanges` title and `discardBeforeLeaving` question) whose Discard closes the dialog and drops the draft and whose Stay returns to it, and an outside press does nothing.

Implementation: `src/components/settings-dialog/settings-dialog.tsx`, `src/components/settings-dialog/use-settings-draft.ts`
Verification: `src/components/settings-dialog/settings-dialog.test.tsx`, `e2e/settings-dialog.spec.ts`

### UIC-SETTINGS-DIALOG-4.3 - Refused Save

In `save` mode, an `onSave` that throws or rejects with the error `createSettingsError(section, message)` makes (a `SettingsError`) shall refuse the Save without the footer error of UIC-SETTINGS-DIALOG-4.2: the dialog stays open with its draft, the values stay as they were, and the view leaves any search and opens `section`'s page (its first child's page, for a section without settings of its own), whose heading takes focus, with `message` in an [Inline Error](INLINE-ERROR.md) (`ui-settings-view__page-error`, role `alert`) under its header. The message stays until the reader changes a setting, saves again or closes the dialog, and a refusal that comes after its opening was discarded is dropped. Another rejection, or a `section` that opens no page of this view, keeps the footer error with its message.

Implementation: `src/components/settings-dialog/settings-dialog.tsx`, `src/components/settings-dialog/settings-refusal.ts`, `src/components/settings-dialog/settings-view.tsx`, `src/components/settings-dialog/settings-page.tsx`
Verification: `src/components/settings-dialog/settings-dialog.test.tsx`

## UIC-SETTINGS-DIALOG-5 - Layout and hooks

### UIC-SETTINGS-DIALOG-5.1 - Narrow views

The view shall publish which part a narrow view shows as `data-pane`: `nav` until the reader activates a tree row, then `page`; a Back button (`ui-settings-view__back`, the provider's `back` string, the `chevron-left` glyph, `chevron-right` in a right-to-left locale) in the page header returns to `nav` and focuses the current tree row. When activating a row hides the tree, focus moves from the row to the page's heading; a tree that stays beside the page keeps it. While the query is not blank the pane is `page`. The reference stylesheet makes the view a size container: from 560 pixels it shows the search box and tree in a column beside the page and hides the Back button; below it, it shows the search box above the part `data-pane` names, and the focus ring of the page's heading runs into neither the Back button above it nor the description below.

Implementation: `src/components/settings-dialog/settings-view.tsx`, `labs/reference/settings-dialog.css`
Verification: `src/components/settings-dialog/settings-view.test.tsx`, `e2e/settings-dialog.spec.ts`

### UIC-SETTINGS-DIALOG-5.2 - Hooks and caller attributes

`SettingsView` and `SettingsDialog` shall carry the hooks below, append the caller's `className` to their roots and forward caller `data-*` attributes and `id` to them. The view publishes `data-state`: `page` while it shows a page, `results` while a query has matches and `no-results` while it has none.

Implementation: `src/components/settings-dialog/settings-view.tsx`, `src/components/settings-dialog/settings-dialog.tsx`
Verification: `src/components/settings-dialog/settings-view.test.tsx`, `src/components/settings-dialog/settings-dialog.test.tsx`

## Hooks

| Hook                                 | Kind      | Values                          | Description                                              |
| ------------------------------------ | --------- | ------------------------------- | -------------------------------------------------------- |
| `ui-settings-view`                   | root      |                                 | The view.                                                |
| `ui-settings-view__layout`           | slot      |                                 | The frame that lays out the search box, tree and page.   |
| `ui-settings-view__search`           | slot      |                                 | The search box.                                          |
| `ui-settings-view__nav`              | slot      |                                 | The navigation landmark around the tree.                 |
| `ui-settings-view__tree`             | slot      |                                 | The section tree (also `ui-tree`).                       |
| `ui-settings-view__page`             | slot      |                                 | The page area: a page or the search results.             |
| `ui-settings-view__page-header`      | slot      |                                 | The back button, title and description of a page.        |
| `ui-settings-view__back`             | slot      |                                 | The Back button of a narrow view.                        |
| `ui-settings-view__page-title`       | slot      |                                 | The page heading.                                        |
| `ui-settings-view__page-description` | slot      |                                 | The section's description.                               |
| `ui-settings-view__page-error`       | slot      |                                 | A refused Save's message on its section's page.          |
| `ui-settings-view__page-body`        | slot      |                                 | The default rows or the custom page.                     |
| `ui-settings-view__results`          | slot      |                                 | The search results: a group around a property scope.     |
| `ui-settings-view__empty`            | slot      |                                 | The notice of a query nothing matches.                   |
| `data-state`                         | attribute | `page`, `results`, `no-results` | What the page area shows.                                |
| `data-pane`                          | attribute | `nav`, `page`                   | The part a narrow view shows.                            |
| `data-setting`                       | attribute | the setting's `id`              | On each setting's property row.                          |
| `ui-settings-dialog`                 | root      |                                 | The dialog (also `ui-dialog`).                           |
| `data-apply-mode`                    | attribute | `immediate`, `save`             | On the dialog: when changes take effect.                 |
| `data-dirty`                         | attribute | `true`                          | On a save-mode dialog whose draft differs from `values`. |
