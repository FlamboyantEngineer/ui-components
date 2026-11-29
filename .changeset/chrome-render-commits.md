---
'@flamboyantengineer/ui-components': minor
---

Fewer renders and commits for unchanged content. `ScrollRegion`, `ScrollOverview` and the editor scrollbars set no state when a measure finds the same geometry, so a content change that moves nothing commits nothing. `AnnotationMargin` draws a card again only when its annotation, state, place or `renderCard` changes, and the layer and margin commit once when drawn again unchanged. A `TabsTrigger` drawn again with equal props does not render, so React Aria keeps its collection and a tab list commits once. `MenubarMenu` takes `items` as a function too, called only while its menu is drawn, so a bar of closed menus builds no entries.
