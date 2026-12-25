# Property Panel

`PropertyPanel` lays out the labelled settings of one subject, such as the options of a selected shape in an editor's side pane. It is a family: the panel holds collapsible `PropertySection`s (categories), `PropertyGroup`s of rows under an optional heading, collapsible `PropertyCard`s for a group of related settings, and `PropertyRow`s that pair a label with the caller's value or field. `PropertyStrip` with its `PropertyStripCell`s lays out several small controls in one row, and `PropertyIconGroup` names a run of icon buttons. The parts take their content from the caller; `PropertyScope` filters them by a host-owned query, and `isSearchable` adds a built-in search box to the panel. Records compared in columns belong in a table, and a framed group of content outside a panel is a [Card](CARD.md).

## UIC-PROPERTY-PANEL-1 - Panel

### UIC-PROPERTY-PANEL-1.1 - Structure

`PropertyPanel` shall render a `<section>` named by its `aria-label` or `aria-labelledby`, holding its `header` in the `ui-property-panel__header` slot when one is given and its children in the `ui-property-panel__body` slot. A header that renders nothing draws no slot. In the reference sheet the panel takes its width from its box, not its content (it is a size container): it fills the column it sits in, also as an item of a column that aligns its items to the start, and keeps at least 12rem in a box that shrinks to fit, such as a table cell.

Implementation: `src/components/property-panel/property-panel.tsx`
Verification: `src/components/property-panel/property-panel.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-1.2 - Label layout

`labelLayout` shall publish `data-label-layout` on the panel: `responsive` (the default) lets the stylesheet stack each row's label over its control in a narrow panel, and `inline` keeps labels beside their controls at every width. The reference sheet puts labels on a 112 pixel column beside the control, stacks them below a panel width of 360 pixels in the `responsive` layout and widens the column to 128 pixels from 520 pixels.

Implementation: `src/components/property-panel/property-panel.tsx`, `labs/reference/property-panel.css`
Verification: `src/components/property-panel/property-panel.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-1.3 - Hooks and caller attributes

Every member of the family shall carry its hooks below, append the caller's `className` and forward caller `data-*` attributes to its root. `PropertyPanel`, `PropertyGroup`, `PropertyRow`, `PropertyStrip`, `PropertyStripCell` and `PropertyIconGroup` also forward `id`; a hook value the component writes wins over a caller attribute of the same name.

Implementation: `src/components/property-panel/property-panel.tsx`, `src/components/property-panel/property-section.tsx`, `src/components/property-panel/property-card.tsx`, `src/components/property-panel/property-row.tsx`, `src/components/property-panel/property-strip.tsx`
Verification: `src/components/property-panel/property-panel.test.tsx`

### UIC-PROPERTY-PANEL-1.4 - Sections opened together

Given `expandedKeys`, `defaultExpandedKeys`, `onExpandedChange` or `allowsMultipleExpanded={false}`, the panel shall open and close its sections as a group, with React Aria's `DisclosureGroup` as its body: a section is open while its `id` (a generated key without one) is among the expanded keys, pressing its trigger toggles it there, and `onExpandedChange` reports the new keys. With `allowsMultipleExpanded={false}` opening a section closes the one open before (an accordion); it defaults to `true`, so `expandedKeys` holding every section's `id` opens them all and an empty set closes them all. A section's own `isExpanded`, `defaultExpanded` and `persistKey` then give way to the panel's, while a query still opens matching sections ([UIC-PROPERTY-PANEL-4.2](PROPERTY-PANEL.md#uic-property-panel-42---containers)). Cards keep their own state. Without `expandedKeys` or `defaultExpandedKeys` the panel's keys start from the sections' own `defaultExpanded` (in an accordion only the first section that starts open), so a panel managed for `onExpandedChange` alone opens what its sections ask for. That start is decided while rendering, so the first render, a server render included, already shows the sections that start open. As an accordion the panel opens only the first key of `expandedKeys` or `defaultExpandedKeys` and reports nothing for the others until the reader toggles a section ([UIC-DISCLOSURE-3.2](DISCLOSURE.md#uic-disclosure-32---expanded-keys)). `allowsMultipleExpanded` at its default `true` changes nothing on its own. Without any of these props each section keeps its own state. Giving or removing these props keeps the sections and everything inside them mounted, with their drafts, focus and local state; the panel's uncontrolled keys then start again, except that a panel that goes on managing its sections once `expandedKeys` turns undefined keeps the last keys it was given ([UIC-COMPOSITION-5.1](COMPOSITION.md#uic-composition-51---controllable-values)).

Implementation: `src/components/property-panel/property-panel.tsx`, `src/components/property-panel/property-disclosure.tsx`, `src/components/property-panel/property-section.tsx`, `src/components/property-panel/property-card.tsx`
Verification: `src/components/property-panel/property-panel.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-1.5 - Disabled and read-only panel

`isDisabled` shall disable every library field inside the panel through the field scope, as a disabled [Fieldset](FIELD.md#uic-field-102---shared-disabled-state) does, and publish `data-disabled` on the panel; `isReadOnly` shall make every field inside read-only (its control is read-only and its state refuses changes), as it does the controls without a field around them ([UIC-FIELD-10.2](FIELD.md#uic-field-102---shared-disabled-state): `Switch`, `Checkbox`, `SegmentedChoice`, `SearchField`, `Combobox`, `Select`, `FacetList`, `InlineEdit`, `ColorSwatchPicker`, `GridSizePicker`, and the composites `TransferList`, `TagGroup`, `FilterBar`, `ConditionBuilder`, `FileUpload`, `StepListEditor`, `InlineTextField`, `CharacterGrid` and the message and comment composers), and publish `data-readonly`. Section and card triggers stay usable, so the reader can still browse a locked panel. A panel inside a disabled form or fieldset stays disabled.

Implementation: `src/components/property-panel/property-panel.tsx`, `src/components/field/field-scope.ts`, `src/components/field/field-state.ts`
Verification: `src/components/property-panel/property-panel.test.tsx`, `e2e/property-panel.spec.ts`, `src/components/field/field-scope.test.tsx`

## UIC-PROPERTY-PANEL-2 - Sections and cards

### UIC-PROPERTY-PANEL-2.1 - Section disclosure

`PropertySection` shall be a React Aria `Disclosure`: a heading (`headingLevel` chooses 1 to 6; it defaults to one below the enclosing section's heading, as [SectionHeader](SECTION-HEADER.md) does, or 3 outside any, and the content publishes the section's level to the headings inside) holding the trigger button, which reports `aria-expanded`, controls the content and shows a chevron glyph (down while open, pointing to the inline end while closed) before the `title`. The content (`ui-property-section__content`) is a group labelled by the trigger, starting with the `description` when one is given, and stays mounted while the section is closed. A section is open unless `defaultExpanded` is `false`; `isExpanded` with `onExpandedChange` controls it, and `isDisabled` disables the trigger. The root publishes React Aria's `data-expanded`.

Implementation: `src/components/property-panel/property-section.tsx`, `src/components/expand-toggle/expand-toggle.tsx`
Verification: `src/components/property-panel/property-section.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-2.2 - Section count and meta

A section shall show a count in the trigger (`ui-property-section__count`, a small count `Badge`, which the reference sheet draws as a quiet tinted pill with muted digits, secondary to the title, in panels and filters alike): its `count` when given, zero included, with `countVariant` (`subtle` by default or `solid`) passed to the shared Badge, and otherwise the number of properties inside it when there is at least one. Each row inside counts as one property and each card as one. `meta` follows the count inside the trigger.

Implementation: `src/components/property-panel/property-section.tsx`, `src/components/property-panel/scope-tally.ts`
Verification: `src/components/property-panel/property-section.test.tsx`

### UIC-PROPERTY-PANEL-2.3 - Section actions

A section's `actions` shall render in the `ui-property-section__actions` slot after the heading, outside the trigger, so pressing an action never toggles the section.

Implementation: `src/components/property-panel/property-section.tsx`
Verification: `src/components/property-panel/property-section.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-2.4 - Remembered sections

With a `persistKey`, an uncontrolled section shall keep whether it is open through the provider storage under that key and start from the stored value the next time it mounts; a stored value that is not a boolean is ignored, so it starts from `defaultExpanded`. A controlled section ignores the key.

Implementation: `src/components/property-panel/property-disclosure.tsx`, `src/components/property-panel/property-section.tsx`
Verification: `src/components/property-panel/property-section.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-2.5 - Hidden sections

A section with `hidden` shall stay mounted, keeping its rows' state, while the native `hidden` attribute removes it from layout and navigation; its rows then count as no match for a query.

Implementation: `src/components/property-panel/property-section.tsx`
Verification: `src/components/property-panel/property-section.test.tsx`

### UIC-PROPERTY-PANEL-2.6 - Cards

`PropertyCard` shall be a React Aria `Disclosure` whose trigger shows the chevron, the `title` and the `summary` of the values inside, with `actions` after the trigger that do not toggle it. Its body (`ui-property-card__body`) stays mounted while closed. A card is closed unless `defaultExpanded` or `isExpanded` opens it, and counts as one property of its section.

Implementation: `src/components/property-panel/property-card.tsx`
Verification: `src/components/property-panel/property-card.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-2.7 - Overridden values

A row with `isOverridden` (a value set here rather than inherited) shall publish `data-overridden`. A section or card holding such a row, and a card with `isOverridden`, shall publish `data-overridden` and draw an override mark in its trigger (`ui-property-section__override`, `ui-property-card__override`): an image named by the provider string `containsOverrides`.

Implementation: `src/components/property-panel/property-disclosure.tsx`, `src/components/property-panel/property-section.tsx`, `src/components/property-panel/property-card.tsx`, `src/components/property-panel/property-row.tsx`, `src/core/strings.ts`
Verification: `src/components/property-panel/property-section.test.tsx`, `src/components/property-panel/property-card.test.tsx`

### UIC-PROPERTY-PANEL-2.8 - Revealing a field

Before a [Form](FORM.md) moves focus to a field inside a property panel (a blocked submit, `validate()`, a blocker's or a problem's `focus()`), the containers that hide it shall show it, through the field scope's `reveal` ([UIC-FIELD-3.12](FIELD.md#uic-field-312---revealed-before-focus)): each collapsed section or card around it opens, outermost first, and a row the query hides lifts the query ([UIC-PROPERTY-PANEL-4.7](PROPERTY-PANEL.md#uic-property-panel-47---lifting-the-query)). An uncontrolled section or card opens itself and reports it through `onExpandedChange`; a controlled one asks its owner through `onExpandedChange(true)`, and one the panel opens asks the panel, which reports the new keys. A field that is already visible opens nothing. The fields keep their values and validation whether hidden or shown, and a section hidden by its own `hidden` stays hidden.

Implementation: `src/components/property-panel/property-disclosure.tsx`, `src/components/property-panel/property-section.tsx`, `src/components/property-panel/property-card.tsx`, `src/components/property-panel/property-row.tsx`, `src/components/field/field-scope.ts`, `src/components/field/field-form.ts`
Verification: `src/components/property-panel/property-section.test.tsx`, `e2e/property-panel.spec.ts`

## UIC-PROPERTY-PANEL-3 - Rows and groups

### UIC-PROPERTY-PANEL-3.1 - Row structure

`PropertyRow` shall render its `label` in the `ui-property-row__label` slot, then the control slot holding its children followed by the `unit` and the `hint`, then the `description` and the `actions`, each slot only when given. A text label is drawn through `TextMatch`. In the reference sheet, rows in the panel body, a section, a group or a card body share that container's columns: the label column is as wide as the container's longest label, up to 40% of its width (a longer label wraps), with an 8-pixel gap before the controls, so a short label sits close to its control and every control in the container starts on one line; a row elsewhere takes a fixed label column. A field placed in a row adds no label column or gap of its own.

Implementation: `src/components/property-panel/property-row.tsx`, `labs/reference/property-panel.css`
Verification: `src/components/property-panel/property-row.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-3.2 - Label association

With `htmlFor` the label shall be a `<label>` for that control, so the control is named by it and pressing the label focuses it. Without `htmlFor` the label is a `<div>` and the control slot is a group named by it. The label's id is `<id>-label` from the row's `id`, or derives from a generated id.

Implementation: `src/components/property-panel/property-row.tsx`
Verification: `src/components/property-panel/property-row.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-3.3 - Row states

`isRequired` shall draw an asterisk after the label (`ui-property-row__required`), hidden from assistive technology since the control announces the requirement, and publish `data-required`. `wide` shall publish `data-wide`, from which the reference sheet puts the label above a large control spanning the row.

Implementation: `src/components/property-panel/property-row.tsx`, `labs/reference/property-panel.css`
Verification: `src/components/property-panel/property-row.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-3.4 - Groups

`PropertyGroup` shall render its rows under its `title` (`ui-property-group__heading`, drawn through `TextMatch`) when one is given; a group with a title is a `group` named by it, and one without is a plain run of rows.

Implementation: `src/components/property-panel/property-panel.tsx`
Verification: `src/components/property-panel/property-panel.test.tsx`

### UIC-PROPERTY-PANEL-3.5 - Strips

`PropertyStrip` shall lay out its `PropertyStripCell`s in one inline run. A cell shows its `letter` before its control, hidden from assistive technology with its `label` as the letter's native tooltip, so each control carries its own accessible name.

Implementation: `src/components/property-panel/property-strip.tsx`
Verification: `src/components/property-panel/property-strip.test.tsx`

### UIC-PROPERTY-PANEL-3.6 - Icon groups

`PropertyIconGroup` shall be a `group` named by its `aria-label` or `aria-labelledby` holding the caller's icon buttons, publishing `variant` as `data-variant`: `separate` (the default) frames each button, and `segmented` frames the run once with dividers.

Implementation: `src/components/property-panel/property-panel.tsx`, `labs/reference/property-panel.css`
Verification: `src/components/property-panel/property-panel.test.tsx`, `e2e/property-panel.spec.ts`

### UIC-PROPERTY-PANEL-3.7 - Inherited values and reset

`PropertyRow` given `inherited` shall show, after the control slot, the `ui-property-row__inherited` slot: the localized `inheritedValue` label (`ui-property-row__inherited-label`), the inherited `value` (`ui-property-row__inherited-value`) and its `source` when one is given (`ui-property-row__inherited-source`). Whether the row overrides that value comes only from `isOverridden`, never from the control's value, so an explicit empty value is an override like any other. An overridden row given `onReset` shall show, after the description, a reset button (`ui-property-row__reset`) named by the localized `resetToInherited` and described by the row's label; pressing it calls `onReset`, and the caller clears its own value. A row that is not overridden shows no reset button.

Implementation: `src/components/property-panel/property-row.tsx`, `labs/reference/property-panel.css`
Verification: `src/components/property-panel/property-row-inheritance.test.tsx`, `e2e/property-panel.spec.ts`

## UIC-PROPERTY-PANEL-4 - Filtering

### UIC-PROPERTY-PANEL-4.1 - Matching rows

`PropertyScope` shall split its `query` into terms as [Text Match](TEXT-MATCH.md) does (ignoring case and turning `/`, `_` and `-` into spaces). A row shall match while every term occurs in the text of its enclosing section title, group title and card title, its text label and its `keywords`, taken together. A row that does not match gets the native `hidden` attribute and stays mounted, so a draft in its control survives filtering; a stylesheet that gives the parts a `display` keeps `[hidden]` parts out of layout, as the reference sheet does. An empty or blank query hides nothing.

Implementation: `src/components/property-panel/property-scope.tsx`, `src/components/property-panel/scope-tally.ts`, `src/components/property-panel/property-row.tsx`, `labs/reference/property-panel.css`
Verification: `src/components/property-panel/property-scope.test.tsx`, `e2e/property-panel-scope.spec.ts`

### UIC-PROPERTY-PANEL-4.2 - Containers

While a query is active, a group and a section shall hide while no row inside matches, and a card while neither its title nor a row inside matches. A section or card that stays visible opens and ignores presses of its trigger; when the query clears, each returns to the open state it had before, whether the user chose it, it was stored or the caller controls it. Counts keep the number of properties inside, matching or not. Until every part mounted inside a container has reported, as in server rendering and the first client render, the container treats its match count as unknown and stays visible, so a preset query never hides a matching row before effects run.

Implementation: `src/components/property-panel/scope-tally.ts`, `src/components/property-panel/property-panel.tsx`, `src/components/property-panel/property-section.tsx`, `src/components/property-panel/property-card.tsx`, `src/components/property-panel/property-disclosure.tsx`
Verification: `src/components/property-panel/property-scope.test.tsx`, `e2e/property-panel-scope.spec.ts`

### UIC-PROPERTY-PANEL-4.3 - Marked text

Below a scope, each occurrence of a term shall be marked through `TextMatch` in section, group and card titles, text row labels and any other `TextMatch` label, such as a field's. Marks leave the text and accessible names unchanged.

Implementation: `src/components/property-panel/property-scope.tsx`
Verification: `src/components/property-panel/property-scope.test.tsx`, `e2e/property-panel-scope.spec.ts`

### UIC-PROPERTY-PANEL-4.4 - No match

The scope shall keep a place for a notice (`ui-property-scope__status`) after its content. While a query is active and every part has reported that no row matches, it holds a small `EmptyState` with the provider string `noPropertyMatches` for the trimmed query, followed, when `onClear` is given, by a button named by the provider string `clearFilter` that calls it. Otherwise it is empty, also in server rendering and the first client render, before the parts have reported. A visually hidden status region (`role="status"`) beside it says the provider string `noResults` while the notice shows, so a reader hears it once rather than the whole sentence again after every key.

Implementation: `src/components/property-panel/property-scope.tsx`, `src/core/strings.ts`
Verification: `src/components/property-panel/property-scope.test.tsx`, `e2e/property-panel-scope.spec.ts`

### UIC-PROPERTY-PANEL-4.5 - Hooks and caller attributes

`PropertyScope` shall carry the hooks below on a `<div>` around its content, append the caller's `className`, and forward `id` and caller `data-*` attributes to it.

Implementation: `src/components/property-panel/property-scope.tsx`
Verification: `src/components/property-panel/property-scope.test.tsx`

### UIC-PROPERTY-PANEL-4.6 - Custom matching

With `filter`, a row shall match while `filter(text, query)` returns true, where `text` joins the texts [UIC-PROPERTY-PANEL-4.1](#uic-property-panel-41---matching-rows) names with single spaces and `query` is the query as typed, in place of holding every term; a card's name is matched the same way. Any nonblank query is then active, also one such as `/`, `_` or `-` that holds no terms, for rows, cards, containers and the no-match message alike; a blank query still filters nothing, and marks still show the query's terms.

Implementation: `src/components/property-panel/property-scope.tsx`, `src/components/property-panel/scope-tally.ts`
Verification: `src/components/property-panel/property-scope.test.tsx`, `e2e/property-panel-scope.spec.ts`

### UIC-PROPERTY-PANEL-4.7 - Lifting the query

When a field in a row the query hides is about to take focus ([UIC-PROPERTY-PANEL-2.8](PROPERTY-PANEL.md#uic-property-panel-28---revealing-a-field)), the scope shall lift the query: nothing filters and no text is marked until the query changes, and `onClear`, when given, is called so the host can empty its search box. A panel with built-in search empties its own query.

Implementation: `src/components/property-panel/property-scope.tsx`, `src/components/property-panel/scope-tally.ts`, `src/components/property-panel/property-row.tsx`
Verification: `src/components/property-panel/property-section.test.tsx`

### UIC-PROPERTY-PANEL-4.8 - Overlays opened from a row

The scope shall end at the body of a popover, menu, dialog or drawer opened from inside it, as a form does ([UIC-FORM](FORM.md)): the rows, cards and groups in that body show whatever the query, they count neither as properties nor as matches of the panel, and no text there is marked. A `PropertyScope` or a panel with a query of its own inside the body filters as anywhere else.

Implementation: `src/components/property-panel/scope-tally.ts`, `src/components/property-panel/property-scope.tsx`
Verification: `src/components/property-panel/property-scope.test.tsx`

## UIC-PROPERTY-PANEL-5 - Contract

### UIC-PROPERTY-PANEL-5.1 - Panel and search box

`PropertyPanel` with `isSearchable` shall keep any supplied `header` content and add a [Search Field](SEARCH-FIELD.md) (`ui-property-panel__search`) named by the provider string `filterLabel` from that label (`Filter <label>` in lower case), with the `searchPlaceholder` in it. A panel named through `aria-labelledby` uses the provider string `search` for the input. The shared reference stylesheet wraps header content and search at narrow widths. Typing filters the panel's children by the query as a `PropertyScope` does, and Enter never submits a form around the panel.

Implementation: `src/components/property-panel/property-panel.tsx`, `src/core/strings.ts`
Verification: `src/components/property-panel/property-panel-search.test.tsx`, `e2e/property-panel-search.spec.ts`

### UIC-PROPERTY-PANEL-5.2 - Clearing

While the query is not empty the search field's clear button shall follow the input; pressing it, or Escape in the input, empties the query and leaves focus in the input. The no-match message's clear button empties the query and moves focus to the input, so focus never falls to the page when the message goes away.

Implementation: `src/components/property-panel/property-panel.tsx`
Verification: `src/components/property-panel/property-panel-search.test.tsx`, `e2e/property-panel-search.spec.ts`

### UIC-PROPERTY-PANEL-5.3 - Hooks and caller attributes

The panel's root shall carry `ui-property-panel`, append the caller's `className`, and take `id`, caller `data-*` attributes and `labelLayout` as a `PropertyPanel` does.

Implementation: `src/components/property-panel/property-panel.tsx`
Verification: `src/components/property-panel/property-panel-search.test.tsx`, `e2e/property-panel-search.spec.ts`

### UIC-PROPERTY-PANEL-5.4 - Controlled query and matching

`query` with `onQueryChange` shall control the search box's query, so a host can restore or link to a search, and `defaultQuery` start an uncontrolled one; `onQueryChange` reports every change, typing and clearing alike. A supplied `query` or `defaultQuery` also filters without drawing a search box when `isSearchable` is false. An unconfigured panel inherits any enclosing `PropertyScope` rather than replacing it. The panel always holds its content in a `ui-property-scope` div, whose status region it draws only while it has a query, `filter` or `isSearchable` of its own, so a panel that gains or loses one at runtime keeps its content mounted, with its drafts, focus and expansion. `filter` shall pass to the scope ([UIC-PROPERTY-PANEL-4.6](PROPERTY-PANEL.md#uic-property-panel-46---custom-matching)).

Implementation: `src/components/property-panel/property-panel.tsx`
Verification: `src/components/property-panel/property-panel-search.test.tsx`, `e2e/property-panel-search.spec.ts`

## Hooks

| Hook                                | Kind      | Values                  | Description                                                                                 |
| ----------------------------------- | --------- | ----------------------- | ------------------------------------------------------------------------------------------- |
| `ui-property-panel`                 | root      |                         | The panel's `<section>`.                                                                    |
| `ui-property-panel__header`         | slot      |                         | The header content.                                                                         |
| `ui-property-panel__body`           | slot      |                         | The sections, groups and rows (a disclosure group while the panel opens its sections).      |
| `data-label-layout`                 | attribute | `responsive`, `inline`  | Where row labels sit.                                                                       |
| `ui-property-section`               | root      |                         | A section's disclosure `<div>`.                                                             |
| `ui-property-section__header`       | slot      |                         | The heading and the actions.                                                                |
| `ui-property-section__heading`      | slot      |                         | The heading around the trigger.                                                             |
| `ui-property-section__trigger`      | slot      |                         | The trigger button.                                                                         |
| `ui-property-section__chevron`      | slot      |                         | The disclosure chevron (also `ui-glyph`).                                                   |
| `ui-property-section__title`        | slot      |                         | The title.                                                                                  |
| `ui-property-section__override`     | slot      |                         | The override mark.                                                                          |
| `ui-property-section__count`        | slot      |                         | The count (also `ui-badge`).                                                                |
| `ui-property-section__meta`         | slot      |                         | Passive text after the count.                                                               |
| `ui-property-section__actions`      | slot      |                         | The section's buttons.                                                                      |
| `ui-property-section__content`      | slot      |                         | The disclosure panel.                                                                       |
| `ui-property-section__description`  | slot      |                         | Supporting text at the top of the content.                                                  |
| `ui-property-card`                  | root      |                         | A card's disclosure `<div>`.                                                                |
| `ui-property-card__header`          | slot      |                         | The trigger and the actions.                                                                |
| `ui-property-card__trigger`         | slot      |                         | The trigger button.                                                                         |
| `ui-property-card__chevron`         | slot      |                         | The disclosure chevron (also `ui-glyph`).                                                   |
| `ui-property-card__title`           | slot      |                         | The title.                                                                                  |
| `ui-property-card__summary`         | slot      |                         | The summary of the values inside.                                                           |
| `ui-property-card__override`        | slot      |                         | The override mark.                                                                          |
| `ui-property-card__actions`         | slot      |                         | The card's buttons.                                                                         |
| `ui-property-card__body`            | slot      |                         | The disclosure panel.                                                                       |
| `ui-property-group`                 | root      |                         | A group of rows.                                                                            |
| `ui-property-group__heading`        | slot      |                         | The group heading.                                                                          |
| `ui-property-row`                   | root      |                         | A row.                                                                                      |
| `ui-property-row__label`            | slot      |                         | The label (`<label>` with `htmlFor`).                                                       |
| `ui-property-row__required`         | slot      |                         | The asterisk of a required row.                                                             |
| `ui-property-row__control`          | slot      |                         | The control, unit and hint.                                                                 |
| `ui-property-row__unit`             | slot      |                         | The unit after the control.                                                                 |
| `ui-property-row__hint`             | slot      |                         | The caption under the control.                                                              |
| `ui-property-row__description`      | slot      |                         | Supporting text for the row.                                                                |
| `ui-property-row__actions`          | slot      |                         | The row's buttons.                                                                          |
| `ui-property-row__inherited`        | slot      |                         | The inherited value under the control.                                                      |
| `ui-property-row__inherited-label`  | slot      |                         | The words introducing the inherited value.                                                  |
| `ui-property-row__inherited-value`  | slot      |                         | The inherited value.                                                                        |
| `ui-property-row__inherited-source` | slot      |                         | Where the inherited value comes from.                                                       |
| `ui-property-row__reset`            | slot      |                         | The reset-to-inherited button of an overridden row (also `ui-button`).                      |
| `ui-property-strip`                 | root      |                         | An inline run of cells.                                                                     |
| `ui-property-strip-cell`            | root      |                         | One cell of a strip.                                                                        |
| `ui-property-strip-cell__letter`    | slot      |                         | The decorative letter.                                                                      |
| `ui-property-icon-group`            | root      |                         | A named group of icon buttons.                                                              |
| `data-variant`                      | attribute | `separate`, `segmented` | On an icon group: how the buttons are framed.                                               |
| `data-overridden`                   | state     | `true`                  | A row, or a section or card holding one, overrides inherited values.                        |
| `data-required`                     | state     | `true`                  | On a row: a value is required.                                                              |
| `data-wide`                         | state     | `true`                  | On a row: the label sits above a control spanning the row.                                  |
| `data-expanded`                     | state     | `true`                  | On a section or card: open (React Aria).                                                    |
| `data-disabled`                     | state     | `true`                  | On the panel: its fields are disabled. On a section and its trigger: disabled (React Aria). |
| `data-readonly`                     | state     | `true`                  | On the panel: its fields are read-only.                                                     |
| `data-focus-visible-within`         | state     | `true`                  | On a section, card or their panel: keyboard focus inside (React Aria).                      |
| `data-hovered`                      | state     | `true`                  | On a trigger: pointer over it (React Aria).                                                 |
| `data-pressed`                      | state     | `true`                  | On a trigger: being pressed (React Aria).                                                   |
| `data-focused`                      | state     | `true`                  | On a trigger: focused (React Aria).                                                         |
| `data-focus-visible`                | state     | `true`                  | On a trigger: keyboard focus (React Aria).                                                  |
| `ui-property-panel__search`         | slot      |                         | The optional built-in search field, alongside header content.                               |
| `ui-property-scope`                 | root      |                         | The div around query-filtered content, also around a panel's content.                       |
| `ui-property-scope__status`         | slot      |                         | The no-match notice.                                                                        |
