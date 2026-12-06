---
'@flamboyantengineer/ui-components': patch
---

`diffLines`, `diffWords`, `diffSequences` and the components built on them (`TextDiff`, `MergeView`, `RedlineCompare`, `mergeThreeWay`, `compareBlocks`) no longer turn a whole text into one change once it differs in more than about a thousand places: a search that stops splits at the furthest point it reached, so the lines in common stay. `compareBlocks` no longer reports a block deleted and inserted in the same change as moved.
