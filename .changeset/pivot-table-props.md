---
'@flamboyantengineer/ui-components': minor
---

PivotTable passes the table's `isLoading`, `loadingMessage`, `errorMessage`, `onRetry`, `emptyState`, `size`, `stickyHeader`, `cellWrap`, `rowHeight` (now pixels or `'auto'`), `estimatedRowHeight` and `handleRef` through, and takes its sort in pivot terms: `sort`, `defaultSort` and `onSortChange` with `PivotSort` (`{ by: 'rows' }` or `{ by: 'value', value, column }`, with a direction). `PivotTableField.aggregate` is typed `PivotAggregateName`.
