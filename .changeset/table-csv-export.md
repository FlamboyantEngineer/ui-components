---
'@flamboyantengineer/ui-components': minor
---

`formatTableCsv` and `formatCsv` serialize rows on their own, quoting by RFC 4180 and prefixing formula-like text with an apostrophe unless `escapeFormulas` is false. A column's `getExportText` replaces its value's text, and rendered content is never read.
