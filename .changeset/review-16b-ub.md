---
'@flamboyantengineer/ui-components': minor
---

`Table`: `onCellsChange` may answer `false`, or a promise of it, to refuse the edits it was given. The edit history leaves a refused edit out, so undo goes back to the value the cell held and never reports the refused one. `TableEditAnswer` names the answer.

`Table`: the select-all checkbox is disabled on an empty, loading or failed table and where every row is disabled, and Control or Command with A selects nothing there, so rows that load later no longer arrive selected.
