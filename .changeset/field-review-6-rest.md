---
'@flamboyantengineer/ui-components': patch
---

`PinInput`'s whole-code selection (Ctrl+A) now acts on the whole code for copy, cut, typing and paste, not on the focused cell. A controlled `Wizard` whose owner refused a move no longer moves focus on the owner's later moves. `SaveStatus` going to `idle` keeps drawing the label it leaves while its exit runs.
