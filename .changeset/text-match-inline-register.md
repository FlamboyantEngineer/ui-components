---
'@flamboyantengineer/ui-components': patch
---

`TextMatchProvider` calls the latest `registerText`, and a new function on every render registers no text again, so an inline `registerText` that updates the host's state no longer loops.
