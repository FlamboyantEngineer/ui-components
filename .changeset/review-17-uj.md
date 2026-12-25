---
'@flamboyantengineer/ui-components': minor
---

Expand all in a `Tree` with `refreshOnExpand` no longer asks for the children of every branch at once. A branch expanded by hand is refreshed as before.

Tab in a `Combobox` whose open list has a `listHeader`, or a failed next page with Retry, goes to those controls, and Tab from the last of them returns to the input. The next Tab picks the highlighted option and leaves the field, as before.

Screen readers hear where an item went when Alt with an arrow key moves a `Tree` row, a `Table` row or column, a `Board` card or column, a tab or a rule of `ConditionBuilder`, once the owner has taken the move. The new provider strings `itemMoved` and `itemMovedInto` word it.

Two fingers zoom and pan a `DiagramCanvas` and a `StateMachineView` on a touch screen, and zoom the page over a linked, measurement or event chart.
