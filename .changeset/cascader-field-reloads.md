---
'@flamboyantengineer/ui-components': patch
---

`CascaderField` loads a branch's children again in each opening of its panels, keeping the earlier children in view until the answer comes, and forgets every loaded branch when `loadChildren` changes, so the host's changes show.
