---
'@flamboyantengineer/ui-components': patch
---

CodeEditor draws only the lines near the viewport token by token, in chunks of lines, and the rest of a long source as plain text, so typing stays quick in sources of thousands of lines. A key also renders the editor once instead of twice.
