---
'@flamboyantengineer/ui-components': patch
---

Tree: a tree with rows renders on the server again. Each row's state read now has a server snapshot, the same states the first client render reads, so hydration matches.
