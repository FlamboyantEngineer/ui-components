---
'@flamboyantengineer/ui-components': patch
---

`parseMarkdown` opens block quotes and lists at most 32 deep (was 256); deeper markers stay paragraph text. Plain lines after deeply nested quotes no longer cost 256 times their length: 80 KB parsed in 7.2 s and now parses in 31 ms.
