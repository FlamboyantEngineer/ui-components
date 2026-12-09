---
'@flamboyantengineer/ui-components': patch
---

LoadMore no longer calls `onLoadMore` after it unmounted: the frame that follows an automatic request is cancelled on unmount, and a detached control or one that takes no room never counts as within reach.
