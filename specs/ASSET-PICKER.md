# Asset Picker

`AssetPicker` browses and searches host assets and returns the selected asset. The host owns alternative text, size and alignment; see `AssetPlacementComposition` in `labs/src/composition-editors.tsx`.

## UIC-ASSET-PICKER-1 - Choosing an asset

### UIC-ASSET-PICKER-1.1 - Browsing and searching

`AssetPicker` shall render a `group` root named by the caller's `aria-label` or `aria-labelledby`, a [Search Field](SEARCH-FIELD.md) labelled by the provider string `assetSearch`, a status (`role="status"`) and a single-selection [Card Grid](CARD.md) of the results named by `assetResults`, one item per asset (`ui-asset-picker__item`, named by its `name`) holding its thumbnail ([Image](IMAGE.md), decorative) and its name. A thumbnail that fails to load shows the provider string `assetThumbnailUnavailable` in its place (the Image's fallback), so the result keeps its box and stays named by the asset's name; the reference sheet bounds thumbnails to one aspect ratio and truncates long names to one line. As it mounts it calls its loader `loadItems('', signal)` (an `AssetPickerLoader`, the shape every picker's `loadItems` has) at once, without waiting for `searchDelay`, which browses; typing calls `loadItems(query, signal)` once typing pauses for `searchDelay` milliseconds (240 by default), aborting the previous search through its signal. Enter in the search field never submits a form around the picker. A loader may return pages (`{ items, cursor }`): the grid asks for the next page as its end scrolls into view. A next page that fails keeps the results shown and draws, below the grid, a notice (`ui-asset-picker__load-failed`) reading `searchFailed` with a `retry` button that asks for the same page again with its cursor. While the first results load the grid shows the provider's `loading`; a search that fails shows `searchFailed`, and one that finds nothing shows `assetsEmpty`, and the status announces the same message the grid shows, and the failure of a next page. The reference sheet keeps results the same size when selection changes.

After a hidden React `Activity` reveals the picker, the first page loads for the query still displayed in the search field. An initial mount continues to browse with an empty query.

Implementation: `src/components/asset-picker/asset-picker.tsx`, `src/components/asset-picker/asset-results.tsx`, `src/utils/use-remote-search.ts`
Verification: `src/components/asset-picker/asset-picker.test.tsx`, `e2e/asset-picker.spec.ts`

### UIC-ASSET-PICKER-1.2 - Placing the chosen asset

Choosing an asset shall select its result. Insert remains disabled until a result is chosen; pressing it calls `onSelect(item)` with the current result for the chosen asset's key. The picker shall render no placement form. Choosing a different result replaces the selection. A search that still lists the key keeps the choice and uses the updated asset details. A search whose results no longer hold the key drops the choice, so Insert is disabled again; the next page only adds results and keeps it.
Implementation: `src/components/asset-picker/asset-picker.tsx`, `src/components/asset-picker/asset-picker-types.ts`
Verification: `src/components/asset-picker/asset-picker.test.tsx`, `e2e/asset-picker.spec.ts`

### UIC-ASSET-PICKER-1.3 - Actions and caller attributes

With `onCancel` the actions (`ui-asset-picker__actions`) shall start with a Cancel button (`cancel`) that calls it; without it there is none. The root appends the caller's `className` and forwards `id`, `ref` and `data-*` attributes.

The choice belongs to one `searchKey`. Changing it immediately clears the choice and removes old results while the new source loads. Even if an ID is reused, Insert waits for the reader to choose a result in the new source.

Implementation: `src/components/asset-picker/asset-picker.tsx`
Verification: `src/components/asset-picker/asset-picker.test.tsx`

### UIC-ASSET-PICKER-1.4 - Search source

`loadItems` may be a new function on every render, such as one written inline that updates the caller's state: each search and page calls the latest one, and a new function alone starts no search and keeps the results shown and their next page. A new `searchKey` (a `Key`, such as a folder or a kind of asset the loader reads) ends the running search and its paging and searches the current query again from its first page; an unchanged `searchKey` never searches again.

Implementation: `src/components/asset-picker/asset-picker.tsx`, `src/utils/use-remote-search.ts`
Verification: `src/components/asset-picker/asset-picker.test.tsx`

## Hooks

| Hook                           | Kind | Values | Description                                                   |
| ------------------------------ | ---- | ------ | ------------------------------------------------------------- |
| `ui-asset-picker`              | root |        | The picker.                                                   |
| `ui-asset-picker__search`      | slot |        | The search field (also `ui-search-field`).                    |
| `ui-asset-picker__results`     | slot |        | The grid of results (also `ui-card-grid`).                    |
| `ui-asset-picker__load-failed` | slot |        | The status and retry below the grid after a next page failed. |
| `ui-asset-picker__item`        | slot |        | One result (also `ui-card-grid-item`).                        |
| `ui-asset-picker__thumbnail`   | slot |        | A result's thumbnail (also `ui-image`).                       |
| `ui-asset-picker__name`        | slot |        | A result's name.                                              |
| `ui-asset-picker__actions`     | slot |        | Cancel and Insert.                                            |
