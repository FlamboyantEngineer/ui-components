---
'@flamboyantengineer/ui-components': minor
---

Overlay vocabulary, one name per idea:

- `ToastRegion` takes `swipeDirection` as an `OverlayEdge` (`top`, `bottom`, `left`, `right`, `start`, `end`), as a drawer's `side` does; `up` and `down` are gone, and `data-swipe-direction` reads `top` and `bottom`. `ToastSwipeDirection` is removed.
- `ToastAction` runs `onPress`, as a dialog action does, instead of `onAction`.
- `DropdownMenu` passes `emptyState`, `highlightMatches`, `virtualized`, `onLoadMore` and `isLoadingMore` to its menu.
