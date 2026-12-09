---
'@flamboyantengineer/ui-components': patch
---

Foundation fixes: an overlay, toast, tooltip or other element that animates in and out (`useEnterExit`) no longer stays mounted when a host stylesheet gives it an animation that repeats for ever; `ProjectionOutlet` never mounts its fallback for a slot whose content arrives in the same commit; `EmptyState` and `EmptyTitle` take their heading level from the enclosing `Section`; `ScrollOverview` paints a scroll container that mounts after it and keeps its marker image while scrolling; the `openMenu` and `chooseMenuItem` test helpers work on a menu that is already open.
