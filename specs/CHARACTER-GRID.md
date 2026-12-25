# Character Grid

`CharacterGrid` chooses a character, such as a symbol to insert into text, from sets the caller supplies: a search field, then one two-dimensional grid whose sections are the caller's categories, with the recently chosen characters first, and a preview naming the character under the pointer or focus. It is meant to sit in a [Popover](POPOVER.md) or a menu panel. Emoji, with their own data, skin tones and custom images, belong in the [Emoji Picker](EMOJI-PICKER.md).

## UIC-CHARACTER-GRID-1 - Grid and choice

### UIC-CHARACTER-GRID-1.1 - Structure

`CharacterGrid` shall render a root `<div role="group">` (`ui-character-grid`) named by `aria-label`, `aria-labelledby` or, without either, the provider's `characterGrid` string, holding a [Search Field](SEARCH-FIELD.md) (`ui-character-grid__search`) named by the `searchCharacters` string, then a React Aria grid list with a grid layout (`ui-character-grid__grid`) named like the root, then the preview. Each of `categories` is a section of the grid (`ui-character-grid__section`, `role="rowgroup"`) headed by its `label` (`ui-character-grid__heading`), holding one cell per character (`ui-character-grid__cell`) that shows `char` and is named by `name`.

Category and cell identities shall remain distinct when category IDs contain whitespace or separator characters. Choosing a cell always reports its original character entry.

Implementation: `src/components/character-grid/character-grid.tsx`, `src/core/strings/picker.ts`
Verification: `src/components/character-grid/character-grid.test.tsx`, `e2e/character-grid.spec.ts`

### UIC-CHARACTER-GRID-1.2 - Choosing

A click on a cell, or Enter on the focused cell, shall call `onSelect` once with that character's entry (`{ char, name }`) and record it as recently chosen ([UIC-CHARACTER-GRID-2.2](#uic-character-grid-22---recently-chosen)).

Inside a disabled fieldset, form or property panel ([UIC-FIELD-10.2](FIELD.md#uic-field-102---shared-disabled-state)) the root shall publish `data-disabled`, and the search field and every cell are disabled. Inside a read-only panel it publishes `data-readonly`: the characters can be searched and read. In neither does a click, or Enter on a cell or in the search field, choose or record one.

Implementation: `src/components/character-grid/character-grid.tsx`
Verification: `src/components/character-grid/character-grid.test.tsx`, `e2e/character-grid.spec.ts`, `src/components/field/field-scope.test.tsx`

### UIC-CHARACTER-GRID-1.3 - Keyboard

The grid shall be one tab stop. The arrow keys move between cells in two dimensions by their positions, across sections; Home and End move to the first and last cell; typing a name's first letters moves to it. The arrow keys, Home and End never reach the surface that holds the grid, even at its edges.

Implementation: `src/components/character-grid/character-grid.tsx`
Verification: `src/components/character-grid/character-grid.test.tsx`, `e2e/character-grid.spec.ts`

### UIC-CHARACTER-GRID-1.4 - Preview

The `ui-character-grid__preview` shall show the character last hovered or focused, or else the first character shown (the one Enter in the search chooses): the character in `ui-character-grid__preview-char`, its name in `ui-character-grid__preview-name` and its code points in Unicode notation (`U+00A9`, separated by spaces for a sequence) in `ui-character-grid__preview-code`. Changing the search text returns it to the first character shown, and while no character is shown it does not render. It is hidden from assistive technology, since the focused cell already announces its name. Hovering or focusing a cell shall redraw the preview, not the cells. The reference stylesheet gives cells and headings fixed heights, so the grid is as tall as a heading and six rows, and settles on whole rows as it scrolls.

Implementation: `src/components/character-grid/character-grid.tsx`, `src/components/character-grid/character-filter.ts`, `src/components/character-grid/character-preview.tsx`
Verification: `src/components/character-grid/character-filter.test.ts`, `src/components/character-grid/character-grid.test.tsx`

### UIC-CHARACTER-GRID-1.5 - Font and columns

With `fontFamily`, `fontWeight`, `fontStyle` and `color`, the root shall publish `--ui-character-grid-font-family`, `--ui-character-grid-font-weight`, `--ui-character-grid-font-style` and `--ui-character-grid-color`, each only when given, and no cell or preview carries an inline style ([UIC-HOOKS-3.2](HOOK-CONTRACT.md)); the reference stylesheet shows the cells and `ui-character-grid__preview-char` in them, so a picker shows symbols as they will look at the caret in the text they go into, and a host stylesheet can still restyle a state of a cell; the size stays the host stylesheet's. With `columns`, each section shall lay its cells out that many to a row (an inline `grid-template-columns` of equal tracks, with the host's stylesheet making the section a grid); the arrow keys move by the cells' positions as before. Without them the grid sets neither, and the host's stylesheet decides.

Implementation: `src/components/character-grid/character-grid.tsx`
Verification: `src/components/character-grid/character-grid.test.tsx`, `e2e/character-grid.spec.ts`

### UIC-CHARACTER-GRID-1.6 - Cell tooltips

Each cell's character shall carry a native tooltip (`title`) reading the character and its code: `Alt+0` and its decimal code point for one code point up to U+00FF (`© Alt+0169`), else its code points in Unicode notation (`€ U+20AC`). The cell keeps its name as its accessible name.

Implementation: `src/components/character-grid/character-grid.tsx`, `src/components/character-grid/character-filter.ts`, `src/components/character-grid/character-preview.tsx`
Verification: `src/components/character-grid/character-filter.test.ts`, `src/components/character-grid/character-grid.test.tsx`

## UIC-CHARACTER-GRID-2 - Search, recent characters and hooks

### UIC-CHARACTER-GRID-2.1 - Search

Text in the search field shall narrow every section to the characters that match, and leave out sections without a match, while the root publishes `data-searching`. A character matches when its name holds every word of the text, ignoring case and accents, when the text is the character itself, or when the text is its code point (`U+00B0`, `u+b0`). A query made only of separators or combining marks matches its literal character. A search shows at most the first 60 matches, in the categories' order, so each typed key rebuilds a short grid however many characters are on offer. With no match the grid gives way to a message (`ui-character-grid__message`) reading the provider's `noResults` string, inside a `role="status"` region that is on the page before it, so a screen reader reads it. Enter in the search field chooses the first character shown (an Enter that belongs to an input method composition, including the key code 229 Enter that confirms a candidate, chooses nothing and records nothing), Down moves focus to it (a Down pressed while an input method is composing stays the input method's), and Escape in the empty field reaches the surface around the grid, so a popover holding it closes.

Implementation: `src/components/character-grid/character-grid.tsx`, `src/components/character-grid/character-filter.ts`, `src/components/character-grid/character-preview.tsx`
Verification: `src/components/character-grid/character-filter.test.ts`, `src/components/character-grid/character-grid.test.tsx`, `e2e/character-grid.spec.ts`

### UIC-CHARACTER-GRID-2.2 - Recently chosen

While nothing is searched, the characters chosen last shall lead the grid in a section headed by the provider's `recentCharacters` string: most recent first, without duplicates, at most 16. With `recentCharacters` the owner holds the list (controlled) and `onRecentCharactersChange` receives the updated list, most recent first, after each choice; otherwise, with `persistKey` the list is kept through the provider's storage adapter under that key, as a JSON array of characters, so it survives remounts; without it, it lasts as long as the grid. Any stored list is read the same way before the grid builds its sections, without waiting for a choice or a write: a stored character that no category offers any longer is left out, a character stored again further down counts once at its first place, and only the first 16 that remain are shown. Unavailable characters do not consume a place when a new choice is saved. An unreadable stored value, or one that is not a list of characters, counts as none.

Implementation: `src/components/character-grid/use-recent-characters.ts`, `src/components/character-grid/character-grid.tsx`
Verification: `src/components/character-grid/character-grid.test.tsx`, `e2e/character-grid.spec.ts`

### UIC-CHARACTER-GRID-2.3 - Auto focus

With `autoFocus`, the grid shall focus its search field when it mounts.

Implementation: `src/components/character-grid/character-grid.tsx`
Verification: `src/components/character-grid/character-grid.test.tsx`, `e2e/character-grid.spec.ts`

### UIC-CHARACTER-GRID-2.4 - Hooks and caller attributes

`CharacterGrid` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to its root.

Implementation: `src/components/character-grid/character-grid.tsx`, `labs/reference/character-grid.css`
Verification: `src/components/character-grid/character-grid.test.tsx`

### UIC-CHARACTER-GRID-2.5 - Rendering every cell

`CharacterGrid` shall render every cell of its sections, each section with its heading, and read its sections, the recent characters and the cell of a focused element from lookups built once per set of categories, search text and recent characters, so hovering, focusing and re-rendering for other reasons do not walk the categories again. It offers no `virtualized` option ([UIC-COLLECTIONS-1.1](COLLECTIONS.md#uic-collections-11---virtualized-rendering)): React Aria's grid layout places no section headings, and the library writes no layout classes of its own (I1). A caller with thousands of characters splits them into categories, which the search narrows to at most 60 cells (UIC-CHARACTER-GRID-2.1).

Implementation: `src/components/character-grid/character-grid.tsx`, `src/components/character-grid/use-recent-characters.ts`
Verification: `src/components/character-grid/character-grid.test.tsx`

## Hooks

| Hook                              | Kind      | Values     | Description                                                                |
| --------------------------------- | --------- | ---------- | -------------------------------------------------------------------------- |
| `ui-character-grid`               | root      |            | The grid's `<div role="group">`.                                           |
| `ui-character-grid__search`       | slot      |            | The search field (also `ui-search-field`).                                 |
| `ui-character-grid__grid`         | slot      |            | The grid list.                                                             |
| `ui-character-grid__section`      | slot      |            | One category's section (`role="rowgroup"`).                                |
| `ui-character-grid__heading`      | slot      |            | A section's heading row.                                                   |
| `ui-character-grid__cell`         | slot      |            | One character's cell (`role="row"`).                                       |
| `ui-character-grid__message`      | slot      |            | The message shown when a search matches nothing.                           |
| `ui-character-grid__preview`      | slot      |            | The preview of the hovered or focused character.                           |
| `ui-character-grid__preview-char` | slot      |            | The previewed character.                                                   |
| `ui-character-grid__preview-name` | slot      |            | The previewed character's name.                                            |
| `ui-character-grid__preview-code` | slot      |            | The previewed character's code points.                                     |
| `data-searching`                  | state     | `true`     | On the root: the search field holds text.                                  |
| `data-disabled`                   | state     | `true`     | On the root and each cell: a disabled container disables the grid.         |
| `data-readonly`                   | state     | `true`     | On the root: a read-only container keeps it from choosing.                 |
| `--ui-character-grid-font-family` | property  |            | On the root, given `fontFamily`: the font the characters show in.          |
| `--ui-character-grid-font-weight` | property  |            | On the root, given `fontWeight`: their font weight.                        |
| `--ui-character-grid-font-style`  | property  |            | On the root, given `fontStyle`: their font style.                          |
| `--ui-character-grid-color`       | property  |            | On the root, given `color`: their color.                                   |
| `data-key`                        | attribute |            | Opaque collection key (React Aria): not the character, not for styling.    |
| `data-collection`                 | attribute |            | React Aria's collection identifier on the grid and cells; not for styling. |
| `data-orientation`                | attribute | `vertical` | On the grid: its axis (React Aria).                                        |
| `data-layout`                     | attribute | `grid`     | On the grid: its layout (React Aria).                                      |
| `data-empty`                      | state     | `true`     | On the grid: it holds no cell (React Aria).                                |
| `data-hovered`                    | state     | `true`     | On a cell: under the pointer (React Aria).                                 |
| `data-pressed`                    | state     | `true`     | On a cell: being pressed (React Aria).                                     |
| `data-focused`                    | state     | `true`     | On the grid or a cell: focused (React Aria).                               |
| `data-focus-visible`              | state     | `true`     | On the grid or a cell: focused from the keyboard (React Aria).             |
| `data-focus-visible-within`       | state     | `true`     | On a cell: keyboard focus within it (React Aria).                          |
| `data-focus-within`               | state     | `true`     | On the grid: focus is inside it (React Aria).                              |
