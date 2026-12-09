---
'@flamboyantengineer/ui-components': patch
---

Anchored overlays (menus, tour steps, the floating toolbar, anchored tooltips) no longer pause and measure again one frame after they open when nothing moved: the resize observer's first report counts only when a size changed. A replaced `HoverCard` now closes at once, without its exit animation, as its replacement opens.
