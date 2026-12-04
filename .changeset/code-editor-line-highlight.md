---
'@flamboyantengineer/ui-components': patch
---

CodeEditor draws its highlighted copy a line at a time, each line in its own block, so a typed key draws again only the lines it edited and a caret move draws nothing unless a bracket mark or the completion caret moves.
