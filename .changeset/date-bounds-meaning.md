---
'@flamboyantengineer/ui-components': patch
---

Date bounds are read by their meaning, not their shape: a `YYYY-MM-DD` bound limits a date-and-time field from the start of that day to its end, a date-and-time bound limits a date field, a multiple date field or a relative date field by its day, and a full date limits a `PeriodField` by its month or year. A bound that is no date at all is left out with a development warning instead of silently.
