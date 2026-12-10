---
'@flamboyantengineer/ui-components': minor
---

A controller modal that closes runs its exit and `onExitComplete` before `DialogHost` removes it, while its result still settles at once. A host torn down with the modal open runs no exit. A `render` entry renders again with `isOpen: false` once it closes, until its modal calls the `onExitComplete` it received; the `Dialog` a render draws follows that state on its own, so only a modal of the host's own needs `isOpen` and `onExitComplete` passed on.
