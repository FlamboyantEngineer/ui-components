---
'@flamboyantengineer/ui-components': patch
---

`CodeBlock` tokenizes and draws its code line by line and keeps the lines that did not change, so a streaming block costs its new lines only: a chunk of a 1,500-line block took about 100 ms and now takes about 7 ms.
