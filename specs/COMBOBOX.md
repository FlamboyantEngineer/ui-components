# Combobox

`Combobox` is a text input with a list of suggestions, built on React Aria's `ComboBox`, `Group`, `Input`, `Button`, `Popover` and `ListBox`. It is the bare control, named by `aria-label` or `aria-labelledby`; `ComboboxField` (UIC-COMBOBOX-8) gives it the field base's label, description, validation, dirty state, restore, undo, menu and form binding, as `SelectField` does for a select. The reader types freely (with `allowsCustomValue`) or completes the text from the list, and may pick several options, shown as chips in a [Tag Group](TAG-GROUP.md). The combobox filters its own suggestions (`defaultItems`), the caller filters them, synchronously or asynchronously, from `onInputChange` (`items`), or the combobox searches them through the caller's loader as the reader types (`loadItems`). Long lists render virtualized and load more as they scroll ([COLLECTIONS.md](COLLECTIONS.md)); typed text can add a new option, highlight its matches, complete itself inline, and keep the first match highlighted. React Aria provides the roles, the virtual focus in the list and the keyboard behaviour; the combobox declares its own props and hands them to it.

## UIC-COMBOBOX-1 - Field

### UIC-COMBOBOX-1.1 - Structure

`Combobox` shall render, inside its `ui-combobox` root: a field group (`ui-combobox__field`) holding an entry (`ui-combobox__entry`) with the chips of a multiple combobox, for the `search` variant a decorative search glyph (`ui-combobox__search-icon`), and the text input with `role="combobox"` (`ui-combobox__input`); after the entry, the busy indicator and the clear button when they apply, and the React Aria button that opens the list (`ui-combobox__button`, named by the provider's `Show suggestions`). It draws no label, description or error message of its own: `aria-label` or `aria-labelledby` names the input, `aria-describedby` describes it, and the root's `id` is the input's.

Implementation: `src/components/combobox/combobox.tsx`, `labs/reference/combobox.css`
Verification: `src/components/combobox/combobox.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-1.2 - Variants and sizes

`variant` (`default` or `search`) and `size` (`xs`, `sm`, `md` by default, `lg`) shall be published in `data-variant` and `data-size`. The popover shall publish the same `data-size`, so its options, loading, creation and empty rows follow the field's size. The reference sheet draws fields and single-line popup rows at 20, 24, 28 and 32 pixels, with matching type sizes. An `xs` multiple combobox uses the smallest (`sm`) tag-group chips.

Implementation: `src/components/combobox/combobox.tsx`, `labs/reference/combobox.css`
Verification: `src/components/combobox/combobox.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-1.3 - States

`isDisabled`, `isReadOnly`, `isInvalid` (which sets `aria-invalid` on the input) and `isRequired` shall pass to React Aria, which publishes `data-disabled`, `data-readonly`, `data-invalid` and `data-required` on the root and keeps a disabled or read-only list closed even when an open state was explicitly requested; the root also publishes `data-focused` and `data-open`. `loadingState="loading"` marks the caller still fetching suggestions: it publishes `data-loading`, sets `aria-busy="true"` on the input and draws a decorative busy indicator (`ui-combobox__spinner`) in the field.

Implementation: `src/components/combobox/combobox.tsx`, `labs/reference/combobox.css`
Verification: `src/components/combobox/combobox.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-1.4 - Clear button

While the input holds text and the combobox is neither disabled nor read-only, the field shall draw a bare small `Button` (`close` glyph, named by the provider string `clear`, also `ui-combobox__clear`) that empties the input and, for a single combobox, the selection, and returns focus to the input; a pointer press keeps focus in the input throughout, so pressing it while the list is open works too. A multiple combobox keeps its chips, which have their own remove buttons, and reports no change.

Implementation: `src/components/combobox/combobox.tsx`, `src/components/combobox/combobox-frame.tsx`
Verification: `src/components/combobox/combobox.test.tsx`, `src/components/combobox/combobox-chips.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-1.5 - Narrow rows

The reference stylesheet shall keep the field inside the width a flex or grid row gives the combobox, however narrow, empty or with a chosen value and its clear button: the root may shrink below its usual width, its single grid track never grows to the input's intrinsic width, and the input shrinks while the toggle and clear buttons keep their size, in both themes. The field's look at ordinary widths, its popover and its keyboard behaviour are unchanged.

Implementation: `labs/reference/combobox.css`
Verification: `e2e/combobox.spec.ts`

## UIC-COMBOBOX-2 - Suggestions

### UIC-COMBOBOX-2.1 - Options and sections

Suggestions shall be options (`id`, `label`, optional `description`, `icon` as a built-in icon component or element, `shortcut` (UIC-FIELD-11.2), `tooltip` (UIC-FIELD-11.3), and `isDisabled`) or sections (`id`, optional `label`, `options`), the shared picker vocabulary (`PickerOption`, `PickerSection`, [UIC-FIELD-11.1](FIELD.md#uic-field-111---picker-vocabulary)) that `ComboboxOption` and `ComboboxSection` name. An option draws its icon (`ui-combobox__option-icon`), label (`ui-combobox__option-label`) and description (`ui-combobox__option-description`) in a `role="option"` row (`ui-combobox__option`), named by its label and description text (a description of `0` included, one that renders nothing draws no slot); a section draws a group (`ui-combobox__section`) headed by its label (`ui-combobox__section-header`), when it has one. A selected option also draws a decorative check after its content (`ui-combobox__option-indicator`, hidden from assistive technology); the reference sheet hides it and marks the choice by the row's own selected state.

Implementation: `src/components/combobox/combobox-suggestions.tsx`
Verification: `src/components/combobox/combobox-suggestions.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-2.2 - Filtering

With `defaultItems`, the combobox shall show the options whose label contains the typed text, ignoring case and accents whatever the locale's alphabet, and drop sections left empty. With `items`, it shows exactly the given suggestions, so the caller filters them, for example after fetching them from `onInputChange` while `loadingState` is `loading`. The typed text is held by `inputValue` (controlled) or `defaultInputValue`, and every change of it calls `onInputChange` with the text and its reason ([UIC-COMBOBOX-6.1](#uic-combobox-61---change-reasons)).

Implementation: `src/utils/use-text-filter.ts`, `src/components/combobox/combobox-suggestions.tsx`
Verification: `src/utils/use-text-filter.test.tsx`, `src/components/combobox/combobox-suggestions.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-2.3 - Opening

The list shall open in the `dropdown` layer as the reader types (`menuTrigger="input"`, the default), on focus (`focus`) or only on Arrow Down, Arrow Up or the button (`manual`); Arrow Down and Arrow Up open it from the input and the button toggles it. Opening waits for focus-driven scrolling, so tabbing to a field below the viewport keeps its list usable. It closes when the input loses focus or a scroll container of the field scrolls after opening.

Implementation: `src/components/combobox/combobox.tsx`, `src/components/combobox/combobox-suggestions.tsx`, `src/utils/use-frame-flag.ts`
Verification: `src/components/combobox/combobox.test.tsx`, `src/components/combobox/combobox-opening.test.tsx`, `src/utils/use-frame-flag.test.ts`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-2.4 - Keyboard and picking

While the list is open, focus shall stay in the input: Arrow Down and Arrow Up move the highlighted option (the input's `aria-activedescendant`, `data-focused` on the option) and pass over disabled options; Enter or a press picks the option, writes its label to the input, calls `onChange` with its `id` (the value, with `defaultValue` and the controlled `value`, is the picked `id` or `null`) and closes the list; Escape closes the list. An Enter that belongs to an input method composition (`isComposing`, or the key code 229 Enter that confirms a candidate) stays the input method's: it picks nothing and leaves the typed text and the list as they are. A disabled option cannot be picked. Numeric and text ids with the same spelling remain distinct in suggestions and chips, and callbacks retain each id's original type.

Implementation: `src/components/combobox/combobox-suggestions.tsx`, `src/components/combobox/combobox-frame.tsx`
Verification: `src/components/combobox/combobox-suggestions.test.tsx`, `src/components/combobox/combobox-entry.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-2.5 - Custom values

With `allowsCustomValue`, the typed text shall stay when the input loses focus or Escape closes the list, and no option is selected. Custom text is controlled by `inputValue` and `onInputChange`, or starts from `defaultInputValue`; `value` and `defaultValue` remain option ids, so an unknown id does not become custom text. Custom text and form submission retain their original characters without collection-key encoding. Without it, the input returns to the selected option's label (or empties) when the reader leaves it.

Implementation: `src/components/combobox/combobox.tsx`
Verification: `src/components/combobox/combobox.test.tsx`

### UIC-COMBOBOX-2.6 - Empty list

When no suggestion matches, the list shall still open (`allowsEmptyCollection`, true by default) and show the provider string `noResults` in `ui-combobox__empty`.

Implementation: `src/components/combobox/combobox-suggestions.tsx`, `src/core/strings.ts`
Verification: `src/components/combobox/combobox-suggestions.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-2.7 - Popover

The list's popover (`ui-combobox__popover`) shall sit on the `dropdown` layer, publishing `data-layer` and taking its z-index from `useLayerZIndex('dropdown')` ([PORTAL.md](PORTAL.md)), `DEFAULT_DROPDOWN_OFFSET` (4 pixels) below the field and at least as wide as the field, which it publishes as `--ui-trigger-width`, with the listbox (`ui-combobox__listbox`) inside.

Implementation: `src/components/combobox/combobox-suggestions.tsx`, `labs/reference/combobox.css`
Verification: `src/components/combobox/combobox-suggestions.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-2.8 - Hooks and caller attributes

`Combobox` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes, `id` and `ref` to React Aria's `ComboBox`. With `name`, hidden inputs submit the original chosen ids (one per chosen value); with `allowsCustomValue`, the input submits its text. A disabled control submits nothing.

Implementation: `src/components/combobox/combobox.tsx`, `src/components/combobox/combobox-suggestions.tsx`
Verification: `src/components/combobox/combobox.test.tsx`

### UIC-COMBOBOX-2.9 - Suggestion sources

`items` and `defaultItems` shall accept any iterable of options and sections, generators included. The combobox reads each source once, when it receives that source object, and draws the list, the chips, inline completion and the add row from that one copy; a new source object is read again. Chosen keys reach `onChange` and the form as the caller's ids.

Implementation: `src/components/combobox/combobox-state.ts`, `src/components/combobox/combobox.tsx`
Verification: `src/components/combobox/combobox-chips.test.tsx`, `e2e/combobox.spec.ts`

## UIC-COMBOBOX-3 - Picking and entering

### UIC-COMBOBOX-3.1 - Multiple selection with chips

Array values and callbacks require an explicit `selectionMode="multiple"`. In this mode the reader can pick several options, with `value`, `defaultValue` and `onChange` holding the list of ids: picking an option toggles it, keeps the list open (`aria-multiselectable` on the listbox) and clears the typed text. An unchanged controlled selection, the same ids in the same order even in a new array, shall not clear typed search text as the host, the input or the loading state rerenders. An id the list repeats counts once, at its first place, so stored data with a repeat never breaks the collection, and the next `onChange` reports the list without it. The chosen options shall show, in value order, as chips in the library's `TagGroup` (`ui-combobox__chips`, also `ui-tag-group`, sized like the field) at the start of the field group, named by the provider's `selectedValues` string from `aria-label`, or from the text of the elements `aria-labelledby` names (a field's label among them) once rendered; `aria-labelledby` ids are found in the combobox's own tree (the shadow root holding it, else its document), never in an outer document. A chip shows its option's label, or the label it had when last listed if the suggestions no longer list it, or its id. A chip also retains its most recently listed icon when suggestions change. Only current selections are remembered; removing a selection releases its cached option. On an editable combobox each chip offers the tag group's remove button, and Delete or Backspace on a focused chip removes it; when that removes the last chip while focus is on a chip or its remove button, focus moves to the input rather than to the page; a disabled or read-only one offers no removal. React Aria hides everything but the input and the list from assistive technology while the list is open.

Implementation: `src/components/combobox/combobox.tsx`, `src/components/combobox/combobox-chips.tsx`, `src/components/combobox/combobox-frame.tsx`
Verification: `src/components/combobox/combobox-chips.test.tsx`, `src/components/combobox/combobox-search.test.tsx`, `e2e/combobox.spec.ts`, `test/field-families.test.ts`

### UIC-COMBOBOX-3.2 - Adding an option

`onCreateOption` shall end the options, while the trimmed typed text is not empty and no option has it as its label (ignoring case, and whether letters are written composed or with combining marks), with an action row (`ui-combobox__create`, `role="option"`) reading the provider's `createOption` string with the text ("Add “Kiwi”"). Enter on the highlighted row or a press on it shall call `onCreateOption` with the text and close the list without selecting anything; the caller adds the option, and may select it.

Implementation: `src/components/combobox/combobox-suggestions.tsx`, `src/components/combobox/combobox.tsx`, `src/core/strings/field.ts`
Verification: `src/components/combobox/combobox-suggestions.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-3.3 - Highlighting the first match

With `autoHighlight`, while the list is open and no option is highlighted, the first enabled option (or the add row when nothing else matches) shall be highlighted after each change of the text, so Enter or Tab picks it. Arrow Down and Arrow Up move the highlight from there.

Implementation: `src/components/combobox/combobox-effects.ts`, `src/components/combobox/combobox-options.ts`
Verification: `src/components/combobox/combobox-entry.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-3.4 - Inline completion

With `completesInline`, typing or pasting that inserts text and leaves the caret at the end of the input shall complete it in the input with the rest of the label of the first enabled option, in list order, whose label starts with the typed text (ignoring case and composition), keeping the typed characters as typed and selecting the added part, so the next keystroke replaces it; that option is highlighted, so Enter or Tab picks it. An insertion or replacement inside the text keeps its caret and completes nothing, deleting text never completes it again until the next insertion at the end, and text composition is left alone. The list stays filtered by the typed text rather than the completion; the input publishes `aria-autocomplete="both"`.

Implementation: `src/components/combobox/combobox-frame.tsx`, `src/components/combobox/combobox.tsx`, `src/components/combobox/combobox-effects.ts`, `src/components/combobox/combobox-options.ts`
Verification: `src/components/combobox/combobox-entry.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-3.5 - Chip icons

A chip of a multiple combobox shall draw its option's `icon` (a built-in icon component or an element, such as an avatar) before its label, in an `Icon` that also carries `ui-combobox__chip-icon` and is hidden from assistive technology, so the chip is named by its label alone. A chip whose option has no icon draws none.

Implementation: `src/components/combobox/combobox-chips.tsx`, `labs/reference/combobox.css`
Verification: `src/components/combobox/combobox-chips.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-3.6 - Native form reset

A native reset of the form the combobox submits with shall apply once every listener has seen it, and never when one cancelled it: then the chosen options, the input's text and the submitted values stay, with no change reported. A reset that goes through puts back the value the combobox mounted with: an uncontrolled combobox returns to `defaultValue`, and a controlled one reports that value through `onChange` once. People Picker, built on the combobox, does the same.

Implementation: `src/components/combobox/combobox.tsx`, `src/components/combobox/combobox-reset.tsx`, `src/utils/use-native-reset.ts`
Verification: `src/components/combobox/combobox.test.tsx`

### UIC-COMBOBOX-3.7 - Known options

The combobox shall remember the option of every chosen id it has listed or picked, single and multiple, and name the chosen ids from it once the suggestions no longer list them, such as after a later search with `loadItems` or a change of the caller's `items`: leaving the field (Tab, Escape or Enter) after typing a search that does not list the chosen option shows its label in the input again, with the clear button, and the submitted value stays that id. A value that came from outside is remembered from the first time its option is listed. It keeps only the options of the current value. `knownOptions` shall name chosen ids that arrive from outside and the suggestions do not list now, such as a saved value: a chip shows the known option's label and icon, and a single combobox's input shows its label once the list is closed. A listed suggestion with the same id names it first, then `knownOptions`, then the remembered option, and neither is ever listed: they join React Aria's collection only while the list is closed. An id nothing names still shows itself on a chip and empties a single input.

Implementation: `src/components/combobox/combobox.tsx`, `src/components/combobox/combobox-state.ts`, `src/components/combobox/combobox-picked-text.tsx`, `src/components/combobox/combobox-options.ts`, `src/components/combobox/combobox-chips.tsx`
Verification: `src/components/combobox/combobox-picked.test.tsx`, `src/components/combobox/combobox-chips.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-3.8 - Chip part names

A multiple combobox shall name its chips as shadcn/ui's combobox does (UIC-HOOKS-1.6): each chip (`ui-tag-group__tag`) is `combobox-chip`, its remove button (`ui-tag-group__remove`) `combobox-chip-remove`, and the input after the chips `combobox-chip-input` rather than `combobox-input`. A `TagGroup` elsewhere carries no names.

Implementation: `src/components/combobox/combobox-chips.tsx`, `src/components/combobox/combobox-frame.tsx`
Verification: `src/components/combobox/combobox-chips.test.tsx`

## UIC-COMBOBOX-4 - Long lists and option content

### UIC-COMBOBOX-4.1 - Virtualized list

Without `virtualized`, the list of suggestions renders virtualized by itself when it opens with more than 100 suggestions, and keeps the choice while it is open, so neither filtering nor suggestions that arrive swap the list under the reader or lose the highlighted option and the scroll offset (only a list that was empty, or that grows past 500 suggestions other than page by page, turns virtual while open); `virtualized={false}` keeps every option in the document and `virtualized` virtualizes any list. With `virtualized`, the listbox shall render inside a React Aria `Virtualizer` with a `ListLayout` ([UIC-COLLECTIONS-1.1](COLLECTIONS.md#uic-collections-11---virtualized-rendering)) that measures each row, drawing only the options in view of the listbox, positioned absolutely, while the keyboard reaches every option and each keeps its hooks, `aria-setsize` and `aria-posinset`. Filtering, sections, the add row and the loading row work the same. Opening and closing the list keeps every option's item, so neither draws an option again, and the options the caller knows (`knownOptions`, a people picker's `knownPeople`) join the list only while it is closed, without new items for the suggestions. The highlighted option stays in view while the rows around it are measured, however their heights differ, on opening and after each key, until the reader scrolls by hand.

Implementation: `src/components/field/field-picker-list.tsx`, `src/components/combobox/combobox-suggestions.tsx`, `src/components/combobox/combobox-state.ts`, `src/utils/use-open-list-virtualization.ts`, `src/utils/use-highlight-kept-in-view.ts`
Verification: `src/components/combobox/combobox-suggestions.test.tsx`, `src/components/combobox/combobox-renders.test.tsx`, `e2e/combobox.spec.ts`, `src/utils/use-open-list-virtualization.test.ts`, `src/utils/use-highlight-kept-in-view.test.tsx`

### UIC-COMBOBOX-4.2 - Loading more

`onLoadMore` or `loadingState="loadingMore"` shall end the list with React Aria's `ListBoxLoadMoreItem` ([UIC-COLLECTIONS-1.2](COLLECTIONS.md#uic-collections-12---loading-more-inside-a-collection)), which calls `onLoadMore` when it scrolls into the list's view while it is not `loadingMore`; while it is, it draws a row (`ui-combobox__load-more`) reading the provider's `loading` string, alone in place of the empty state when no option is listed. `loadingState="loading"` still marks the field busy while the first suggestions load.

Implementation: `src/components/field/field-picker-list.tsx`, `src/components/combobox/combobox-suggestions.tsx`
Verification: `src/components/combobox/combobox-suggestions.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-4.3 - Match highlighting

With `highlightMatches`, each option label shall mark the terms of the typed text (not an inline completion) with [Text Match](TEXT-MATCH.md) marks (`ui-text-match`), ignoring case and accents.

Implementation: `src/components/combobox/combobox-suggestions.tsx`
Verification: `src/components/combobox/combobox-suggestions.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-4.4 - Custom option content

`renderOption(option, state)` shall draw the content of each option row instead of its icon, label and description, receiving the option and the row's state (the shared `SelectableState`: `isFocused`, `isFocusVisible`, `isSelected`, `isHovered`, `isPressed` and `isDisabled`). The row keeps its `option` role, its hook and its label as the text that the filter matches and the input shows once picked.

Implementation: `src/components/combobox/combobox-suggestions.tsx`
Verification: `src/components/combobox/combobox-suggestions.test.tsx`, `e2e/combobox.spec.ts`

## UIC-COMBOBOX-5 - Remote search and open state

### UIC-COMBOBOX-5.1 - Searching suggestions

With `loadItems(query, signal)`, the combobox shall list the suggestions the loader returns for the trimmed input text instead of `items` and `defaultItems`, unfiltered, in the order returned; they may be options or sections. Only an open list searches: opening the list, or a new source (UIC-COMBOBOX-5.8) while it is open, searches the current text at once, and a change of the text searches it once `searchDelay` milliseconds (240 by default) have passed since the last keystroke. While the input shows the label the combobox wrote for a pick (or reverted to), the query is the empty text, so opening the list again after a pick lists what the empty text finds, not the picked option alone; the next keystroke searches the typed text. Text shorter than `minSearchLength` (1 by default; 0 also searches the empty text) runs no search; the list then shows `items` or `defaultItems` as given, unfiltered (for example recently used options), or nothing. A newer search aborts the signal of the one it replaces, whose results never show. Closing the list cancels a search delay, pending request or pending page. The closed list keeps the last completed results so a picked option keeps its label, and reopening searches from its first page.

Implementation: `src/components/combobox/combobox-search.ts`, `src/components/combobox/combobox-state.ts`, `src/utils/use-remote-search.ts`
Verification: `src/components/combobox/combobox-search.test.tsx`, `src/utils/use-remote-search.test.ts`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-5.2 - Search status

While a search runs, the combobox shall be loading as with `loadingState="loading"` (UIC-COMBOBOX-1.3): `data-loading`, `aria-busy="true"` on the input and the busy indicator, keeping the previous results listed. A list with no option says, in `ui-combobox__empty` and in order of precedence, the provider string `loading` while a search runs, `searchFailed` after the latest search rejected, `typeToSearch` while the text is shorter than `minSearchLength`, and otherwise the empty state (UIC-COMBOBOX-5.4).

Implementation: `src/components/combobox/combobox-search.ts`, `src/components/combobox/combobox-state.ts`, `src/components/combobox/combobox-suggestions.tsx`, `src/core/strings/field.ts`
Verification: `src/components/combobox/combobox-search.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-5.3 - Paged results

`loadItems` may return a page, `{ items, cursor }` (the shared `RemotePage`), instead of a list. While the latest results have a `cursor`, the list shall end with the loading row of UIC-COMBOBOX-4.2; when it scrolls into view the combobox calls `loadItems(query, signal, cursor)` without waiting for `searchDelay` and appends that page, showing the provider string `loading` in the row while it loads. An option repeated within or across pages keeps its first position, including its original section, and uses its latest metadata. Repeated sections merge under their first position and latest heading. Numeric and text IDs stay distinct, and a section and an option may share an ID. A page without a `cursor` ends the list; a first page is asked for with the query and signal alone. `loadItems` owns paging. Use `onLoadMore` and `loadingState="loadingMore"` only when the caller manages paging. A cursor belongs to the search whose page returned it: it is passed back only with that search's query and source (UIC-COMBOBOX-5.8), and only while that search is the latest. A new source ends the running search and the next page of the results shown; an open list searches its text again from the first page. While a newer search runs, after a search fails and after a next page fails, the list offers no next page. A failed next page keeps the options already listed and draws, below the listbox, a notice (`ui-combobox__load-failed`, inside a `role="status"` region the open list always holds) reading the provider's `searchFailed` with a `retry` button that asks for the same page again (`loadItems(query, signal, cursor)` with the failed page's cursor); focus returns to the input after the press, as in the list header. A failed search lists no earlier results, and a page or search that a newer search replaced is dropped whenever it settles, leaving the latest search's pages and pagination as they are.

Implementation: `src/components/combobox/combobox-search.ts`, `src/components/combobox/combobox-state.ts`, `src/components/combobox/combobox-options.ts`, `src/components/combobox/combobox-values.ts`, `src/utils/use-remote-search.ts`
Verification: `src/components/combobox/combobox-search.test.tsx`, `src/components/combobox/combobox-search-pages.test.tsx`, `src/utils/use-remote-search.test.ts`, `e2e/combobox.spec.ts`, `test/field-families.test.ts`

### UIC-COMBOBOX-5.4 - Empty state

`emptyState` shall be the content of an empty list (`ui-combobox__empty`) in place of the provider string `noResults`, for any source of suggestions, while no search status applies (UIC-COMBOBOX-5.2) and no loading row stands in for it.

Implementation: `src/components/combobox/combobox-search.ts`, `src/components/combobox/combobox-suggestions.tsx`
Verification: `src/components/combobox/combobox-search.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-5.5 - List header

`listHeader` shall draw its content at the top of the popover, above the listbox, in `ui-combobox__list-header`, for controls such as filters that change `loadItems` or `items`. The header renders only in the shown popover, never in the hidden copy the combobox collects its options from, so any control works in it, including a library field with its context menu. Focus moving into the header keeps the list open. After a press on a button, checkbox or other pressable control in the header, focus returns to the input, so the reader keeps typing and moving through the options; a text field, select, slider or other control that takes typed or arrow-key input keeps the focus a click gives it, with its own keys. Escape that such a control leaves unhandled (one it handled calls `preventDefault`, and the list stays open) closes the list and returns focus to the input, except an Escape that belongs to an input method composition (`isComposing`, or key code 229), which is the input method's. The reference sheet spaces the header 6px around its controls and keeps no empty message line for a field in it, so the header ends 6px below the control whether the list is populated, empty or loading; a message that shows still takes its line.

Implementation: `src/components/combobox/combobox-suggestions.tsx`, `src/components/combobox/combobox-list-header.tsx`, `labs/reference/combobox.css`
Verification: `src/components/combobox/combobox.test.tsx`, `e2e/combobox.spec.ts`

### UIC-COMBOBOX-5.6 - Open state

The list's open state shall be controllable: `isOpen` (controlled) or `defaultOpen` sets it, and `onOpenChange` reports each change the reader asks for (typing, the button, the arrow keys, Escape, a pick, leaving the input). A controlled list the caller does not change stays as `isOpen` says; closing it commits the text as Escape does. A list open when the field turns disabled or read-only, by its own props or a disabled fieldset or form, shall close through `onOpenChange(false)`, once and with the reason `lock`, with focus left on the input, pick nothing and stay closed when the field unlocks, until the reader opens it; a controlled `isOpen` is drawn closed while locked.

Implementation: `src/components/combobox/combobox-state.ts`, `src/components/combobox/combobox-effects.ts`, `src/utils/use-close-when-locked.ts`
Verification: `src/components/combobox/combobox.test.tsx`, `src/components/combobox/combobox-locking.test.tsx`

### UIC-COMBOBOX-5.7 - Input reference and focus on mount

`inputRef` shall receive the text input element, and `autoFocus` shall focus the input when the combobox mounts.

Implementation: `src/components/combobox/combobox.tsx`, `src/components/combobox/combobox-frame.tsx`
Verification: `src/components/combobox/combobox.test.tsx`

### UIC-COMBOBOX-5.8 - Search source

`loadItems` may be a new function on every render, such as one written inline that updates the caller's state: each search and page calls the latest one, and a new function alone starts no search and keeps the results and their next page. The source of the results is `searchKey` (a `Key`) together with whether a loader is given: a new `searchKey`, or a loader given where there was none, is a new source (UIC-COMBOBOX-5.1, 5.3), and an unchanged `searchKey` never searches again. A host whose loader starts reading something else, such as a filter in the list header, says so with a new `searchKey`.

Implementation: `src/components/combobox/combobox-search.ts`, `src/components/combobox/combobox-control.tsx`, `src/utils/use-remote-search.ts`
Verification: `src/components/combobox/combobox-search.test.tsx`, `src/utils/use-remote-search.test.ts`

### UIC-COMBOBOX-5.9 - Tab to the controls beside the options

While the open list draws a list header (UIC-COMBOBOX-5.5) or the retry of a failed next page (UIC-COMBOBOX-5.3) with a control Tab reaches, Tab in the input shall move focus to the first such control instead of picking the highlighted option and leaving the field. Tab from the last control of the header goes on to the retry when there is one, else returns to the input; Shift+Tab from the first control returns to the input. The list stays open and the text and the choice stay as they are. Once Tab has gone through the header, the next Tab in the input picks the highlighted option and leaves the field as in any combobox, so Tab never turns in a circle; a list opened again, or a retry that appears later, is visited again. Shift+Tab in the input leaves the field.

Implementation: `src/components/combobox/combobox-header-tab.ts`, `src/components/combobox/combobox-list-header.tsx`, `src/components/combobox/combobox-frame.tsx`
Verification: `src/components/combobox/combobox-header-tab.test.tsx`, `e2e/combobox.spec.ts`

## UIC-COMBOBOX-6 - Change reasons

### UIC-COMBOBOX-6.1 - Change reasons

`onChange`, `onInputChange` and `onOpenChange` shall keep the value as their first argument and pass a details object second, `{ reason }`, so a handler that reads only the value still fits:

- `onChange` (`ComboboxChangeReason`): `select` for a picked option, by keyboard, pointer, touch or an assistive technology's click; `remove` for a chip removed by its button, Delete or Backspace; `clear` for the clear button, or the text of a single combobox emptied, which empties its value; `reset` for a native form reset ([UIC-COMBOBOX-3.6](#uic-combobox-36---native-form-reset)).
- `onInputChange` (`ComboboxInputChangeReason`): `input` for text the reader typed, inline completion included; `clear` for the clear button; `sync` for text the combobox wrote itself, the chosen option's label after a pick, on mount or after a controlled `value`, or the text reverted by Escape or leaving the field; `reset` for a native form reset.
- `onOpenChange` (`ComboboxOpenChangeReason`): on opening, `input`, `focus` or `manual` (the arrow keys and the button); on closing, `select` after a pick or an added option, `dismiss` for Escape, the button or leaving the field, and `lock` when the field turns disabled or read-only ([UIC-COMBOBOX-5.6](#uic-combobox-56---open-state)).

The reason describes what the reader did; it never exposes a building block's event.

Implementation: `src/components/combobox/combobox-reasons.ts`, `src/components/combobox/combobox-state.ts`, `src/components/combobox/combobox.tsx`
Verification: `src/components/combobox/combobox-reasons.test.tsx`

### UIC-COMBOBOX-6.2 - Callback order

The callbacks shall come in this order:

- Picking an option of a single combobox: `onChange` (`select`), `onOpenChange(false)` (`select`), then `onInputChange` with its label (`sync`). A multiple combobox reports `onChange` and keeps the list open.
- The clear button: `onChange(null)` (`clear`) for a single combobox, then `onInputChange('')` (`clear`); the focused input then opens the list (`input`).
- Removing a chip: `onChange` (`remove`) alone.
- Typing: `onInputChange` (`input`), then `onOpenChange(true)` (`input`) when typing opens the list. Emptying the text of a single combobox follows with `onChange(null)` (`clear`).
- Escape or leaving the field: `onInputChange` with the chosen label or the kept custom text (`sync`), when it differs, then `onOpenChange(false)` (`dismiss`). When the host kept its value after a pick (a guard, a confirmation it has not answered), leaving with Tab or a blur reports no second `onChange` for that pick: the text goes back to the held value's label. This lasts only while the value stays the one held: once the host sets a value (it takes the pick, or moves the value elsewhere and back), a later Tab pick of that option is a new pick and is reported.
- Adding an option: `onCreateOption` with the text, then `onOpenChange(false)` (`select`); the caller chooses the new option through `value`, which writes its label (`sync`) without an `onChange`.

Implementation: `src/components/combobox/combobox-reasons.ts`, `src/components/combobox/combobox-suggestions.tsx`
Verification: `src/components/combobox/combobox-reasons.test.tsx`

### UIC-COMBOBOX-6.3 - Synchronized text

A controlled `value` the caller changes shall call no `onChange`; the label the combobox then writes reaches `onInputChange` as `sync`. A remote search that runs only for `input` and `clear` therefore searches as the reader types and clears, never because a label was synchronized.

Implementation: `src/components/combobox/combobox-reasons.ts`
Verification: `src/components/combobox/combobox-reasons.test.tsx`

## UIC-COMBOBOX-7 - Composed input and suggestions

### UIC-COMBOBOX-7.1 - Parts

A `Combobox` with children shall let the caller place one `ComboboxInput` and one `ComboboxContent`. The input part uses the combobox's usual framed entry with chips, clear and toggle controls. The content part uses its suggestion list and accepts an explicit placement. Both accept a caller class. The root supplies the same value, query, async options, naming and native form behavior in either layout.

Implementation: `src/components/combobox/combobox.tsx`, `src/components/combobox/combobox-parts.tsx`
Verification: `src/components/combobox/combobox-parts.test.tsx`, `e2e/composed-pickers.spec.ts`

## UIC-COMBOBOX-8 - Field

### UIC-COMBOBOX-8.1 - Combobox field

`ComboboxField` shall be a field (`FieldInputProps`, [FIELD.md](FIELD.md)) whose control is a `Combobox`, with the root `ui-combobox-field` (also `ui-field`) publishing `data-selection-mode` (`single` or `multiple`). It takes the combobox's own options (the suggestions, `items`, `defaultItems`, `loadItems` and paging, `knownOptions`, `inputValue`, `allowsCustomValue`, the list's options, `variant`, `placeholder` and the open state) and hands the combobox the field's control naming, description, states and size; its value is the combobox's (the picked id or `null`, or the list of ids), `onChange(value)` receives it without the change details, and each pick, chip removal or clear commits at once. A single field with `allowsCustomValue` takes typed text as its value too (UIC-COMBOBOX-8.3). The field's `label` names the input and, for a multiple field, its chips; the field focuses the input after a restore; `inputRef` still receives the input. `loadingState="loading"` draws the combobox's busy indicator; `isPending` is the field's own (a check of the value is running, UIC-FIELD) and does not reach the combobox.

Implementation: `src/components/combobox/combobox-field.tsx`, `labs/reference/combobox.css`
Verification: `src/components/combobox/combobox-field.test.tsx`, `test/field-families.test.ts`

### UIC-COMBOBOX-8.2 - Form binding

Inside a `Form`, `ComboboxField` shall show the form's error for its `name` (`validationErrors`), take part in the form's validity (UIC-FIELD-3) and, while `isRequired` and empty, block its form's submit with the field's own message instead of the browser's (the combobox reports through ARIA only); the picked ids submit under `name`, or the typed text with `allowsCustomValue` (UIC-COMBOBOX-2.8).

Implementation: `src/components/combobox/combobox-field.tsx`
Verification: `src/components/combobox/combobox-field.test.tsx`

### UIC-COMBOBOX-8.3 - Typed text as the value

A single `ComboboxField` with `allowsCustomValue` shall hold a `ComboboxEntry`: `{ id }` for a picked option, `{ text }` for text the reader typed that names no option, or `null`. Typing makes the text the value (`onChange({ text })` on each change; typing over a picked option's label turns the value into text), and the field counts as empty, for `isRequired` and its filled state, only while no option is picked and the trimmed text is empty. Typed text commits on Enter and when focus leaves the field, as a text field's does; a pick, the clear button or emptying the text commits at once, and the clear button empties the value whether it held a picked option or typed text. Dirty state, Restore, Reset and undo cover the text: a restored or controlled `{ text }` is written back into the input, and `{ id }` shows the option's label. The field owns the input's text, so it takes no `inputValue` or `defaultInputValue`; `onInputChange` still reports each change with its reason. A multiple field keeps ids only.

Implementation: `src/components/combobox/combobox-field.tsx`, `src/components/combobox/combobox-picked-text.tsx`
Verification: `src/components/combobox/combobox-field.test.tsx`

## Hooks

| Hook                              | Kind      | Values                                     | Description                                                                                                                                               |
| --------------------------------- | --------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-combobox`                     | root      | `combobox`                                 | The combobox wrapper.                                                                                                                                     |
| `ui-combobox-field`               | root      |                                            | A `ComboboxField`'s root (also `ui-field`); it publishes `data-selection-mode`.                                                                           |
| `ui-combobox__field`              | slot      | `combobox-trigger`                         | The group framing the input and its buttons.                                                                                                              |
| `ui-combobox__entry`              | slot      |                                            | The chips, search glyph and input, which wrap within it so the busy indicator, clear button and list button keep the trailing edge, centred in the field. |
| `ui-combobox__search-icon`        | slot      |                                            | Leading search glyph of the `search` variant.                                                                                                             |
| `ui-combobox__input`              | slot      | `combobox-input`, `combobox-chip-input`    | The text input (`role="combobox"`).                                                                                                                       |
| `ui-combobox__spinner`            | slot      |                                            | Busy indicator while loading.                                                                                                                             |
| `ui-combobox__clear`              | slot      | `combobox-clear`                           | The clear button (also `ui-button`).                                                                                                                      |
| `ui-combobox__button`             | slot      |                                            | The button that opens the list.                                                                                                                           |
| `ui-combobox__popover`            | slot      | `combobox-content`                         | The list's floating surface.                                                                                                                              |
| `--ui-trigger-width`              | property  |                                            | Width of the element the popover opens from, in pixels.                                                                                                   |
| `ui-combobox__listbox`            | slot      | `combobox-list`                            | The `role="listbox"` list.                                                                                                                                |
| `ui-combobox__section`            | slot      | `combobox-group`                           | A group of options.                                                                                                                                       |
| `ui-combobox__section-header`     | slot      | `combobox-label`                           | A section title.                                                                                                                                          |
| `ui-combobox__option`             | slot      | `combobox-item`                            | One `role="option"` row.                                                                                                                                  |
| `ui-combobox__option-icon`        | slot      |                                            | An option's icon (also `ui-icon`).                                                                                                                        |
| `ui-combobox__option-swatch`      | slot      |                                            | An option's color swatch, filled from `--ui-option-swatch-color`.                                                                                         |
| `--ui-option-swatch-color`        | property  |                                            | The color an option's swatch draws, on the swatch.                                                                                                        |
| `ui-combobox__option-label`       | slot      |                                            | An option's label.                                                                                                                                        |
| `ui-combobox__option-description` | slot      |                                            | An option's secondary text.                                                                                                                               |
| `ui-combobox__option-shortcut`    | slot      |                                            | An option's keyboard chord (also `ui-shortcut`), display only (UIC-FIELD-11.2).                                                                           |
| `ui-combobox__option-indicator`   | slot      | `combobox-item-indicator`                  | A selected option's check after its content (also `ui-glyph`).                                                                                            |
| `ui-combobox__empty`              | slot      | `combobox-empty`                           | The empty-list message.                                                                                                                                   |
| `ui-combobox__chips`              | slot      | `combobox-chips`                           | The tag group of a multiple combobox's chips (also `ui-tag-group`).                                                                                       |
| `ui-combobox__create`             | slot      |                                            | The action row that adds the typed text as an option.                                                                                                     |
| `ui-combobox__load-more`          | slot      |                                            | The loading row at the end of the list.                                                                                                                   |
| `ui-combobox__chip-icon`          | slot      |                                            | A chip's icon (also `ui-icon`).                                                                                                                           |
| `ui-combobox__list-header`        | slot      |                                            | The controls above the listbox.                                                                                                                           |
| `ui-combobox__load-failed`        | slot      |                                            | The status and retry below the listbox after a next page failed.                                                                                          |
| `data-variant`                    | attribute | `default`, `search`                        | Variant.                                                                                                                                                  |
| `data-size`                       | attribute | `xs`, `sm`, `md`, `lg`                     | Field and popover size.                                                                                                                                   |
| `data-layer`                      | attribute | `dropdown`                                 | The popover's overlay layer.                                                                                                                              |
| `data-loading`                    | state     | `true`                                     | Suggestions are loading.                                                                                                                                  |
| `data-focused`                    | state     | `true`                                     | Focused (React Aria; root, input and highlighted option).                                                                                                 |
| `data-open`                       | state     | `true`                                     | The list is open.                                                                                                                                         |
| `data-disabled`                   | state     | `true`                                     | Disabled (root, field, input, button, option).                                                                                                            |
| `data-readonly`                   | state     | `true`                                     | Read-only (root).                                                                                                                                         |
| `data-invalid`                    | state     | `true`                                     | Invalid (root, field and input).                                                                                                                          |
| `data-required`                   | state     | `true`                                     | Required.                                                                                                                                                 |
| `data-hovered`                    | state     | `true`                                     | Pointer over the field, input, button or option.                                                                                                          |
| `data-focus-within`               | state     | `true`                                     | Focus inside the field.                                                                                                                                   |
| `data-focus-visible`              | state     | `true`                                     | Keyboard focus.                                                                                                                                           |
| `data-pressed`                    | state     | `true`                                     | The button while the list is open, or a pressed option.                                                                                                   |
| `data-selected`                   | state     | `true`                                     | The chosen option.                                                                                                                                        |
| `data-selection-mode`             | state     | `single`, `multiple`                       | Selection of the options.                                                                                                                                 |
| `data-placement`                  | state     | `top`, `bottom`, `left`, `right`, `center` | Side of the field the popover opened on.                                                                                                                  |
| `data-trigger`                    | state     | `ComboBox`                                 | What opened the popover (React Aria).                                                                                                                     |
| `data-entering`                   | state     | `true`                                     | Popover entry animation.                                                                                                                                  |
| `data-exiting`                    | state     | `true`                                     | Popover exit animation.                                                                                                                                   |
| `data-empty`                      | state     | `true`                                     | The list has no options.                                                                                                                                  |
| `data-collection`                 | state     |                                            | React Aria's collection marker, on the list and options.                                                                                                  |
| `data-key`                        | state     |                                            | Opaque collection key (React Aria): not the `id`, not for styling.                                                                                        |
| `data-layout`                     | state     | `stack`                                    | Listbox layout (React Aria).                                                                                                                              |
| `data-orientation`                | state     | `vertical`                                 | Listbox orientation (React Aria).                                                                                                                         |
