---
'@flamboyantengineer/ui-components': minor
---

`./utils`: `clamp`, `assignOccurrenceKeys`, `toOccurrenceKey` and `layoutLayeredGraph`, with the types `KeyedValue`, `LayeredLayoutEdge`, `LayeredLayoutNode`, `LayeredLayoutOptions` and `LayeredLayoutPosition`, are internal now. Import what you use of them from your own code.

`./utils`: the overlay solver is gone: `resolveOverlayPlacement`, `resolveOverlayGeometry`, `getOverlayBoundary` and `createOverlayPointRect`, with the types `OverlayAlign`, `OverlayBoundary`, `OverlayGeometry`, `OverlayGeometryOptions`, `OverlayMode`, `OverlayOffsetParent`, `OverlayPlacement`, `OverlayPlacementInput`, `OverlayRect`, `OverlaySide` and `OverlaySize`. No component used it. Place your own panel with a `Popover`, or with React Aria.

Public parts nothing used are gone: `useCanvasViewport` with `CanvasViewportOptions`, `CanvasViewportState`, `CanvasViewport`, `CanvasPoint` and `CanvasRect` (draw with `DiagramCanvas`, whose own types are `DiagramViewport`, `DiagramPoint` and `DiagramRect`), `formatFolderPath` with `PathFolder` (walk the folders yourself and give the labels to `formatPath`), `DEFAULT_AVATAR_COLOR_COUNT` (8) and `listFormLayoutPlaces`.

Inside a shadow root, a floating toolbar, code block, diff and room measurement now follow the slots and hosts around them, so a scroller outside the root counts.
