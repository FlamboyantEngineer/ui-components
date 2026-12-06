---
'@flamboyantengineer/ui-components': minor
---

`Table` fixes from review 5 (data and collections):

- A table crossing the automatic virtualization threshold (a page of rows arriving under `onLoadMore`, say) or toggling `virtualized` keeps focus on its row and the scroll area's offset. `Tree` keeps its scroll offset the same way.
- Automatic virtualization counts nested rows (`getChildRows`) at any depth, open or not, as `Tree` does.
- A sort the table owns suspends row reordering, since the table would sort a moved row straight back.
- A cancelled column resize drag keeps, persists and reports nothing in every sizing mode.
- `TableCellEditor.commit(value)` checks the value with the column's `validateValue` for custom editors too and returns the message (or `null`); a refused value keeps the editor open.
- Committing or leaving an editor with the value the cell already holds reports no edit.
