---
'@flamboyantengineer/ui-components': patch
---

Internal cleanup from the anti-slop lint findings: chained `filter`/`map` passes become single passes, values read from untyped sources are narrowed before use, and a few component details follow the lint rules (the dashboard grid settles a tile without rebuilding it on every step). No API or behaviour change.
