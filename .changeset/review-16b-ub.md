---
'@flamboyantengineer/ui-components': minor
---

`Table`: `onCellsChange` may answer `false`, or a promise of it, to refuse the edits it was given. The edit history leaves a refused edit out, so undo goes back to the value the cell held and never reports the refused one. `TableEditAnswer` names the answer.
