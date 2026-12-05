---
'@flamboyantengineer/ui-components': minor
---

Adds `CallbackResult`, the return type of host callbacks that a component may await but never reads (`void | Promise<unknown>`), and names it in every such callback prop. Accepted callbacks are unchanged.
