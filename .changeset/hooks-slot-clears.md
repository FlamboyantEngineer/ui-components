---
'@flamboyantengineer/ui-components': patch
---

Slot hooks clear a caller's attribute for a `false`, `null` or `undefined` value, as root hooks do, and Menubar and Card publish their open and moved states through the hook data instead of hand-written attributes.
