---
'@flamboyantengineer/ui-components': minor
---

BarChart takes `minValue` and `maxValue` to fix the ends of its value axis, so charts side by side can share a scale. CalendarView and Timeline take `firstDayOfWeek`, and the time scale takes it too (`createTimeScale({ firstDayOfWeek })`, `floorToTimeUnit(date, unit, { locale, firstDayOfWeek })`, type `TimeScaleWeekday`). LinkedLineChart's measured pairs are `differentials`, `defaultDifferentials` and `onDifferentialsChange`, and a reading names its pair `differential`. EventChart's custom tooltip is `renderTooltip({ event, start, end })`, as on the other charts.
