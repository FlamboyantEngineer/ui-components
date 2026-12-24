---
'@flamboyantengineer/ui-components': minor
---

`./utils`: `clamp`, `assignOccurrenceKeys`, `toOccurrenceKey` and `layoutLayeredGraph`, with the types `KeyedValue`, `LayeredLayoutEdge`, `LayeredLayoutNode`, `LayeredLayoutOptions` and `LayeredLayoutPosition`, are internal now. Import what you use of them from your own code.

`./utils`: the overlay solver is gone: `resolveOverlayPlacement`, `resolveOverlayGeometry`, `getOverlayBoundary` and `createOverlayPointRect`, with the types `OverlayAlign`, `OverlayBoundary`, `OverlayGeometry`, `OverlayGeometryOptions`, `OverlayMode`, `OverlayOffsetParent`, `OverlayPlacement`, `OverlayPlacementInput`, `OverlayRect`, `OverlaySide` and `OverlaySize`. No component used it. Place your own panel with a `Popover`, or with React Aria.
