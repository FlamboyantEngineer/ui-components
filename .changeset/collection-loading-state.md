---
'@flamboyantengineer/ui-components': minor
---

Collections say what they are loading with one prop, `loadingState?: LoadingState` (`'loading' | 'loadingMore'`, exported from the root), in place of the `isLoading` and `isLoadingMore` booleans: `loading` while the content is fetched, `loadingMore` while a further page loads after the shown items, beside `onLoadMore`. It applies to `Table`, `PivotTable`, `ListView`, `List`, `CardGrid`, `Menu`, `DropdownMenu`, `CommandPalette`, `Combobox`, `ComboboxField`, `Tree`, `Outline` and `ChatList`. The booleans are gone from these components, so every caller that passed them fails to typecheck. `ListView`, `CardGrid` and `Menu` show their loading row in place of the empty state while `loading`. Cards, skeletons, loading regions and toolbar rows keep `isLoading`.
