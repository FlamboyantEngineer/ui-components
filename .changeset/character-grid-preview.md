---
'@flamboyantengineer/ui-components': patch
---

`CharacterGrid`'s preview shows the first character shown (the one Enter in the search chooses) until a cell is hovered or focused, and is left out when nothing matches, instead of an empty band. The reference stylesheet ends the grid on a whole row and fades each edge its cells run past.
