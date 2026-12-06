---
'@flamboyantengineer/ui-components': minor
---

Collections share one vocabulary for their status. `isLoading` means the content is being fetched: `Tree`, `Outline`, `List` and `Table` take it in place of `isPending`, and `Tree`, `Outline` and `List` publish `data-loading` in place of `data-pending`. A further page loading after the shown rows is `isLoadingMore` beside `onLoadMore` on `Table`, `ListView`, `CardGrid`, `Menu`, `CommandPalette` and `Combobox` (was `isLoading`). The notice of an empty collection is `emptyState?: ReactNode` everywhere: it replaces `emptyMessage` on `Tree`, `Outline` and `Table`, and `renderEmptyState` on `ListView`, `CardGrid`, `Menu`, `CommandPalette`, `Combobox`, `TagGroup`, `CalendarView`, `CompletionList` and `StateMachineView`. `usePickerEmptyContent` takes the node too.
