---
'@flamboyantengineer/ui-components': minor
---

`RedlineCompare` and `MergeView` can hold their choices for the host. `RedlineCompare` renames `resolutions` to `decisions` (type `RedlineDecisions`) and adds `defaultDecisions` and `onDecisionsChange(decisions)` beside `onResolve({ decision, row })`, and publishes `data-decision` instead of `data-resolution` on rows. `MergeView` takes `resolutions`, `defaultResolutions` and `onResolutionsChange`, so a stored unfinished merge shows again after a remount; `MergeConflictResolution` replaces `MergeResolution`, and `MergeViewResult.resolutions` lists those objects, with the edited text, instead of resolution names. A merge ends with a line break when the side that changed the final break has one, not only when `ours` does. Deciding a change or resolving a conflict now draws only that row or conflict.
