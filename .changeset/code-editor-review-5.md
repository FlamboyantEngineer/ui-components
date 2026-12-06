---
'@flamboyantengineer/ui-components': patch
---

`CodeEditor` fixes: accepting a JSON key or value completion while its string has no closing quote replaces only the text typed on that line (it deleted up to the next quote in the document), and an unclosed string no longer colors the lines after it. Completion reads the text only up to the caret, and to the end of the object for key completions. An auto-closed bracket is forgotten once the caret moves past it. Under an ancestor `transform: scale()`, the chunks in view are drawn and the gutter stays as tall as the text. A single-line editor keeps the caret after a multi-line paste. The field and surface variants document their own `wrap`, `lineNumbers` and `listDiagnostics` defaults.
