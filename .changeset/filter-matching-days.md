---
'@flamboyantengineer/ui-components': minor
---

Filter matching reads one day rule, folds accents and reads numeric text. `createFilterMatcher`, `createConditionMatcher` and `matchesConditionGroup` take a `timeZone` (pass the provider's `useTimeZone()`): a `Date` and a date and time text with an offset or a zone both fall on the day of their instant there, so the same instant matches the same day either way; `matchesFilterCondition` reads them in the local time zone. Text compares without accents (`cafe` finds `Café`), and a number filter reads plainly written numeric text (`'300'`).
