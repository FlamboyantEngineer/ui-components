---
'@flamboyantengineer/ui-components': minor
---

`DateTimeField` commits a date typed in its segments once, on Enter or when focus leaves the field, instead of on every digit: typing `02/15/1999` no longer commits the years 1, 19 and 199. A calendar pick, a time column, a wheel or button step, a preset and a quick action still commit at once. `pickDate` from `./testing` presses Enter after typing, so it commits as before. The field also asks `isDateUnavailable` about a range's days once per value rather than on every render, compares function values by identity and stops on values that hold themselves, registers its undo once, and mounts its context menu when it first opens.
