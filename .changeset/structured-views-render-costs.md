---
'@flamboyantengineer/ui-components': patch
---

StepListEditor draws only the edited step on a keystroke (40 steps of 3 columns: about 200 ms to 13 ms in jsdom), and TreeCompare draws only the rows an expansion changes and compares the trees again only when they change, not for a new `isEqual` function.
