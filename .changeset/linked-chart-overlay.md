---
'@flamboyantengineer/ui-components': minor
---

`LinkedLineChart` gains an opt-in `layout="overlay"` that draws every channel in one plot over a shared x axis, with a left axis per channel (shared through a channel's `yAxis`), and a vertical color-coded legend that toggles each layer independently. Channels accept a `baseline` level and an acceptance `band` sampled on its own grid. A cursor can be `isPermanent` (movable, not renamable or deletable), for a host-owned origin. For hosts that build their own readings: `readings="hidden"`, `highlights`, `onMarkSelect`, `getPlotActions` and `sampleLinkedChannel()`. `ChartLegend` accepts `orientation`.
