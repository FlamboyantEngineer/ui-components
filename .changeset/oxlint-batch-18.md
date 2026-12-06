---
'@flamboyantengineer/ui-components': patch
---

Internal cleanup from the anti-slop lint findings: oversized components split into smaller parts, catch parameters named `error`, effects that only need to rerun on a change now list their dependencies, and every-commit effects state why. No API or behaviour change.
