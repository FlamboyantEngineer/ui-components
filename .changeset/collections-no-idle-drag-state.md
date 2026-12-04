---
'@flamboyantengineer/ui-components': patch
---

`Table`, `Tree`, `ListView` and `Board` make no drag state until they first reorder, so a collection that does not reorder no longer logs React Aria's "Draggable items … must contain a `<Button slot="drag">`" warning in development builds or runs drag hooks on its rows. The first time reordering turns on, the collection mounts afresh once, keeping selection and focus. Lists and trees keep the caller's `aria-describedby` before any description React Aria adds.
