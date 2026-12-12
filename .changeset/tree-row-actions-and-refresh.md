---
'@flamboyantengineer/ui-components': minor
---

Tree exposes `onItemActivate`, `onItemDoubleClick`, `itemMenu` and `onItemMenuAction` for item-aware row actions. Double-clicks on inline controls stay with the control. Use `refreshOnExpand` or call `reloadChildren(key)` and `reloadExpanded()` on a `TreeHandle` to refresh loaded branches. The second argument of `onLoadChildren` carries the reason and an abort signal.
