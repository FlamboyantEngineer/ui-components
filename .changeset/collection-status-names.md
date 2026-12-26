---
'@flamboyantengineer/ui-components': minor
---

Collections share one vocabulary for their status. What a collection is loading is `loadingState` (see `collection-loading-state.md`): `Tree`, `Outline`, `List` and `Table` take it in place of `isPending`, and `Tree`, `Outline` and `List` publish `data-loading` in place of `data-pending`. The notice of an empty collection is `emptyState?: ReactNode` everywhere: it replaces `emptyMessage` on `Tree`, `Outline` and `Table`, and `renderEmptyState` on `ListView`, `CardGrid`, `Menu`, `CommandPalette`, `Combobox`, `TagGroup`, `CalendarView`, `CompletionList` and `StateMachineSequence`. `usePickerEmptyContent` takes the node too.
