---
'@flamboyantengineer/ui-components': patch
---

Callbacks that components hand out (state objects, controllers, search and page hooks) are typed as function properties, so passing one on carries no unbound `this`. Internal values read from events, editor nodes and props are checked instead of asserted; behaviour is unchanged.
