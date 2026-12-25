---
'@flamboyantengineer/ui-components': minor
---

Expand all in a `Tree` with `refreshOnExpand` no longer asks for the children of every branch at once. A branch expanded by hand is refreshed as before.

Tab in a `Combobox` whose open list has a `listHeader`, or a failed next page with Retry, goes to those controls, and Tab from the last of them returns to the input. The next Tab picks the highlighted option and leaves the field, as before.
