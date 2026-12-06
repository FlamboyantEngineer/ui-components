---
'@flamboyantengineer/ui-components': minor
---

One name for one idea across the library. Boolean capabilities take the `is` prefix: `Menu`, `DropdownMenu`, `MessageComposerMenuButton`, `SelectField`, `Table` and `FacetList` take `isFilterable` (was `filterable`), `PropertyPanel` `isSearchable` (was `searchable`), `Section`, `Label` and `SplitViewPane` `isCollapsible` (was `collapsible`), and `TruncationTooltip` `isExpandable` (was `expandable`); their data attributes are unchanged. `Banner` and `FloatingToolbar` take `onClose` (was `onDismiss`), and `Banner` names its close button with `closeLabel` (was `dismissLabel`). `CopyButton` and `useClipboard` take `feedbackDuration` (was `timeout`). `LoadMore` reports a failed request to `onLoadMoreError` (was `onError`), as `ChatList` already does.
