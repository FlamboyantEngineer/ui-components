---
"@flamboyantengineer/ui-components": minor
---

LinkedLineChart: `allowsYPan` lets a reader Ctrl+drag (Cmd+drag) a y axis to slide its range, with its zero snapping to the plot's middle and to other axes' zeros (Alt drags freely, a `ui-linked-line-chart__zero-guide` line shows the snap). The context menu now depends on where it opens: the data area, the x axis below the plot, or a y axis (Center zero, Align zero with another axis, Reset axis). The keyboard menu keeps every entry under Vertical axes. The `chartResetYZoom` string is now `chartResetYAxes` ("Reset vertical axes"); new strings `chartResetYAxis`, `chartYAxes`, `chartCenterZero` and `chartAlignZero`.
