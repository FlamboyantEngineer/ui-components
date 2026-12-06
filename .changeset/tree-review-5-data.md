---
'@flamboyantengineer/ui-components': minor
---

`Tree` fixes from review 5 (data and collections):

- Moving `currentKey`, a propagated selection, renaming or a branch's load renders only the rows it concerns instead of every row: rows read those states from a store they subscribe to by key, and a row's content renders again only when its own values change.
- A row that cannot move (`reorder.canMove` refuses it) still takes rows beside it, and inside it where `canMoveInto` accepts them; only the dragged row must be movable. A disabled row takes rows beside it but none inside. `TreeMoveRow` gains `isDisabled`, and `getVisibleTreeRows` an `isDisabled` option.
- Selecting all while a filter hides rows selects the shown rows only and reports a set of keys, never `'all'`; with `selectionPropagation` it does not cascade into hidden rows.
