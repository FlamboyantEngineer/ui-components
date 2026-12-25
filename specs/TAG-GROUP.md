# Tag Group

`TagGroup` shows a set of short values, such as chosen filters, labels or people, as tags in one focusable collection built on React Aria's `TagGroup`, `TagList` and `Tag`. The arrow keys move between tags, and with `onRemove` every tag can be removed by its remove button or by Delete and Backspace. Tags take the shared sizes and tones. A single non-interactive value is a [Badge](BADGE.md); a token the reader presses to act is a [Button](BUTTON.md) with the `chip` variant; a field that chooses several values from a list is a multiple [Select Field](SELECT-FIELD.md).

## UIC-TAG-GROUP-1 - Contract

### UIC-TAG-GROUP-1.1 - Structure

`TagGroup` shall render React Aria's `TagGroup` as its root (`ui-tag-group`, a `<div>`) holding a `TagList` (`ui-tag-group__list`, `role="grid"`) named by the group's `aria-label` or `aria-labelledby`. Each `Tag` is a row (`ui-tag-group__tag`, `role="row"`) named by its `textValue`, which defaults to its children when they are plain text, with its children in `ui-tag-group__label`. Buttons and checkboxes in a tag's children are free of the tag's remove-button slot: they need no `slot` and take none of its props, and the tag's own remove button keeps its slot. A collection inside a tag, or in a popover opened from it, such as a select, a combobox or a set of color swatches, keeps its own items and selection.

Implementation: `src/components/tag-group/tag-group.tsx`, `src/components/tag-group/tag-row.tsx`, `src/utils/free-controls.tsx`
Verification: `src/components/tag-group/tag-group.test.tsx`, `e2e/tag-group.spec.ts`

### UIC-TAG-GROUP-1.2 - Items or children

The tags shall be the group's `Tag` children, or, with `items`, the `Tag` its render function returns for each item. A tag's `id` is its key in the group, also when a host component that forwards its props renders the `Tag` ([UIC-COMPOSITION-4.2](COMPOSITION.md#uic-composition-42---collection-items-behind-a-host-component)): selection, disabled keys and removal reach it by that `id`. Numeric and text keys with the same spelling stay distinct through selection, removal and reordering; callbacks retain the original key types. Rendering new items or children updates the tags, their content and their names. The render function runs again for an item only when the item is another object, or when one of `dependencies` changes: a function whose text depends on something else, such as the page's locale, lists it there.

Implementation: `src/components/tag-group/tag-group.tsx`
Verification: `src/components/tag-group/tag-group.test.tsx`

### UIC-TAG-GROUP-1.3 - Sizes

`size` shall publish `data-size` on the root: `sm`, `md` (the default) or `lg`. The reference sheet draws 18, 22 and 26 pixel tags. At every size the label shows descenders, capitals and accents whole ([UIC-LABS-3.7](LABS.md#uic-labs-37---control-scale)).

Implementation: `src/components/tag-group/tag-group.tsx`, `labs/reference/tag-group.css`
Verification: `src/components/tag-group/tag-group.test.tsx`, `e2e/tag-group.spec.ts`

### UIC-TAG-GROUP-1.4 - Tones

Every tag shall publish `data-tone`: its own `tone`, else the group's `tone`, else `neutral`, from the shared tones (`neutral`, `info`, `success`, `warning`, `danger`). A change of the group's tone or size updates tags already rendered. The tone is never the only signal: the tag's text states the value.

Implementation: `src/components/tag-group/tag-group.tsx`, `labs/reference/tag-group.css`
Verification: `src/components/tag-group/tag-group.test.tsx`, `e2e/tag-group.spec.ts`

### UIC-TAG-GROUP-1.5 - Empty state

While the group holds no tag, the list shall publish `data-empty` and show `emptyState` inside `ui-tag-group__empty`; without `emptyState` it shows nothing.

Implementation: `src/components/tag-group/tag-group.tsx`
Verification: `src/components/tag-group/tag-group.test.tsx`, `e2e/tag-group.spec.ts`

### UIC-TAG-GROUP-1.6 - Hooks and caller attributes

`TagGroup` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes, `id` and `ref` to its `<div>` root. `Tag` appends its `className` and forwards caller `data-*` attributes and `ref` to its row, so a caller can mark a tag (for example `data-change="added"`); hook values win over caller attributes of the same name.

Implementation: `src/components/tag-group/tag-group.tsx`
Verification: `src/components/tag-group/tag-group.test.tsx`

### UIC-TAG-GROUP-1.7 - Identity tags

`Tag variant="identity"` shall publish `data-variant="identity"`. Its content may be a `UserIdentity`, including inside a bare preview button. The reference sheet removes leading and block padding when an avatar is present, so its outline bounds the pill; labels without an avatar retain normal padding. Removal, keyboard navigation, disabled state and accessible names remain the tag group's contract.

Implementation: `src/components/tag-group/tag-group.tsx`, `labs/reference/tag-group.css`
Verification: `src/components/tag-group/tag-group.test.tsx`, `e2e/tag-group.spec.ts`

### UIC-TAG-GROUP-1.8 - Render cost

A tag shall cost about what a bare React Aria tag costs, so a table column or a page of tag groups stays cheap. Its row is the library's own (`tag-row.tsx`): React Aria's `Tag` row, cell, keys and data attributes without its subscription to the interaction modality, so a switch between keys and pointer renders no tag of its own accord. Its label and remove button sit behind a memo: a tag rendered again with the same content, a parent render of a group with the same props, and a change of items draw no remove button again; only an added tag draws one. The remove button is a bare React Aria button with the library `Button`'s element, hooks and name, and none of its tooltip or action state. React Aria still renders every row of a list when the list itself renders again, which a modality switch does for every collection (`useGridList`); that cost is upstream.

Implementation: `src/components/tag-group/tag-group.tsx`, `src/components/tag-group/tag-row.tsx`
Verification: `src/components/tag-group/tag-group-renders.test.tsx`

## UIC-TAG-GROUP-2 - Interaction

### UIC-TAG-GROUP-2.1 - Keyboard

Only one tag shall be in the tab order: the last focused one, or the first at the start. The arrow keys, Home and End move between tags, passing over disabled ones, and Tab moves from the focused tag to its remove button, if it has one, and then out of the list.

Implementation: `src/components/tag-group/tag-group.tsx`
Verification: `src/components/tag-group/tag-group.test.tsx`, `e2e/tag-group.spec.ts`

### UIC-TAG-GROUP-2.2 - Removal

With `onRemove`, each enabled tag shall publish `data-allows-removing` and end with a remove button (`ui-tag-group__remove`, a `Button` with the `close` glyph named by the provider string `remove` read with the tag's name, "Remove Apple"). Pressing it, or Delete or Backspace on a focused tag, calls `onRemove` with the set of keys to remove: that tag's, or every selected tag's when the focused tag is selected. The keys act on the tag itself and its remove button only: pressed in a text field, a button or another control inside the tag they are that control's. When the caller removes the focused tag, focus moves to a neighbouring tag. A removable tag that holds focus from the keyboard (or a screen reader's virtual cursor on a device without touch) is described by the provider string `removeTagDescription` ("Press Delete to remove tag."); other tags, and a tag the pointer focused, carry no description. Without `onRemove`, tags draw no remove button, ignore Delete and Backspace and stay focusable, so a read-only set stays readable and navigable.

Implementation: `src/components/tag-group/tag-group.tsx`, `src/components/tag-group/tag-row.tsx`, `src/core/strings.ts`
Verification: `src/components/tag-group/tag-group.test.tsx`, `src/components/tag-group/tag-group-renders.test.tsx`, `e2e/tag-group.spec.ts`

### UIC-TAG-GROUP-2.3 - Disabled tags and read-only group

A tag with `isDisabled`, listed in the group's `disabledKeys`, or inside a disabled fieldset, form or property panel ([UIC-FIELD-10.2](FIELD.md#uic-field-102---shared-disabled-state)), shall publish `data-disabled`, leave the tab order and arrow-key path, and draw no remove button. A list whose tags are all disabled is no tab stop either.

With `isReadOnly`, or inside a read-only property panel, the group shall publish `data-readonly` and be as one without `onRemove`: its tags stay focusable, and presses and keys neither remove nor select one. `isReadOnly={false}` keeps the group editable in a read-only container.

Implementation: `src/components/tag-group/tag-group.tsx`
Verification: `src/components/tag-group/tag-group.test.tsx`, `e2e/tag-group.spec.ts`, `src/components/field/field-scope.test.tsx`

### UIC-TAG-GROUP-2.4 - Selection

With `selectionMode` (`single` or `multiple`), pressing a tag shall select it: `selectedKeys` or `defaultSelectedKeys`, tag keys or `'all'`, with `onSelectionChange`, called with the shared `Selection` (a set of keys or `'all'`), hold the selection, `disallowEmptySelection` keeps one tag selected, and selected tags publish `data-selected` and `aria-selected`.

One-shot generators supplied for selected, initial or disabled keys keep their values across unrelated rerenders. Controlled updates preserve the primitive's range-selection anchor; mutable Sets and arrays still reflect membership changes.

Implementation: `src/components/tag-group/tag-group.tsx`
Verification: `src/components/tag-group/tag-group.test.tsx`, `e2e/tag-group.spec.ts`

## Hooks

| Hook                   | Kind      | Values                                            | Description                                                               |
| ---------------------- | --------- | ------------------------------------------------- | ------------------------------------------------------------------------- |
| `ui-tag-group`         | root      |                                                   | The group's `<div>`.                                                      |
| `ui-tag-group__list`   | slot      |                                                   | The list of tags (`role="grid"`, or `group` while empty).                 |
| `ui-tag-group__tag`    | slot      |                                                   | One tag (`role="row"`).                                                   |
| `ui-tag-group__label`  | slot      |                                                   | A tag's content.                                                          |
| `ui-tag-group__remove` | slot      |                                                   | A tag's remove button (also `ui-button`).                                 |
| `ui-tag-group__empty`  | slot      |                                                   | The empty state inside the list.                                          |
| `data-variant`         | attribute | `default`, `identity`                             | On a tag: plain value or avatar-bounded identity.                         |
| `data-size`            | attribute | `sm`, `md`, `lg`                                  | On the root: the tags' scale.                                             |
| `data-tone`            | attribute | `neutral`, `info`, `success`, `warning`, `danger` | On a tag: its tone.                                                       |
| `data-key`             | attribute |                                                   | Opaque collection key (React Aria): not the `id`, not for styling.        |
| `data-collection`      | attribute |                                                   | React Aria's collection identifier on the list and tags; not for styling. |
| `data-selection-mode`  | attribute | `single`, `multiple`                              | On a tag: the group's selection mode, when it has one (React Aria).       |
| `data-empty`           | state     | `true`                                            | On the list: it holds no tag (React Aria).                                |
| `data-allows-removing` | state     | `true`                                            | On a tag: the group has `onRemove` (React Aria).                          |
| `data-selected`        | state     | `true`                                            | On a tag: selected (React Aria).                                          |
| `data-disabled`        | state     | `true`                                            | On a tag: disabled (React Aria).                                          |
| `data-readonly`        | state     | `true`                                            | On the group: its tags are not removed or selected.                       |
| `data-hovered`         | state     | `true`                                            | On a tag: under the pointer, when it can be selected (React Aria).        |
| `data-pressed`         | state     | `true`                                            | On a tag: being pressed (React Aria).                                     |
| `data-focused`         | state     | `true`                                            | On the list or a tag: focused (React Aria).                               |
| `data-focus-visible`   | state     | `true`                                            | On the list or a tag: focused from the keyboard (React Aria).             |
