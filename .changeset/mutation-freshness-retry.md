---
'@flamboyantengineer/ui-components': patch
---

`mutation-freshness` retries GitHub server errors (5xx) with growing waits instead of failing the check on one bad gateway.
