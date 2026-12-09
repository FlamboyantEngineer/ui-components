---
'@flamboyantengineer/ui-components': minor
---

LineChart reads each date of its series once per series and time zone, so a resize or a legend toggle reads no date again, and date-times ending in `Z` or an offset are read without a time-zone conversion. The time scale gains `mapInstant(instant)` for a caller that has read its values already.
