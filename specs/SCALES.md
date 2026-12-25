# Scales

`createLinearScale`, `createTimeScale` and `createBandScale` map data values to positions, such as pixels along an axis, and make the ticks an axis labels. [Sparkline](CHART.md) draws with a linear scale; charts and time-based views build on them. They are pure functions with no dependency on the page, so a host can use them for its own drawings.

The linear and time scales return a scale whose `map` turns a value into a position, whose `invert` turns a position back into a value, whose `ticks` lists `{ value, position, label }` marks, and whose `format` writes a value as a tick label. The band scale maps categories to the bands of a bar chart and ticks the middle of each band.

## UIC-SCALES-1 - Linear scale

### UIC-SCALES-1.1 - Mapping

`createLinearScale({ domain, range })` shall map a value to a position in proportion: the first end of the domain to the first end of the range and the second to the second, so reversed ends flip the scale (a vertical axis whose values grow upward). Finite endpoints shall map exactly, including when their difference overflows or one end is much smaller than the other. Values beyond the domain extrapolate unless `clamp` is set, which keeps positions inside the range. `invert` maps a position back to its value, also clamped when `clamp` is set. The scale exposes its `domain` and `range`.

Implementation: `src/utils/linear-scale.ts`
Verification: `src/utils/linear-scale.test.ts`, `e2e/chart-sparkline.spec.ts`

### UIC-SCALES-1.2 - Truthful edges

An end of the domain or range that is not a finite number shall read as 0. A domain whose ends are equal maps every value to the middle of the range and has one tick, at that value. `map` and `invert` return `NaN` for a point that is not a finite number, so a caller skips it rather than drawing it at an edge.

Implementation: `src/utils/linear-scale.ts`
Verification: `src/utils/linear-scale.test.ts`

### UIC-SCALES-1.3 - Ticks

`ticks()` shall return the multiples of a round step that fall inside the domain, in increasing order, each with its position and label. The step is 1, 2 or 5 times a power of ten, chosen so that about `tickCount` steps (5 by default, with the request clamped to 1–1000) span the domain; values are written without floating-point noise (`0.3`, not `0.30000000000000004`). Tick generation shall terminate for adjacent representable numbers, return no duplicate values and use the smallest positive number when a step underflows. An unrepresentable step falls back to one tick at the lower end.

Implementation: `src/utils/linear-scale.ts`
Verification: `src/utils/linear-scale.test.ts`

### UIC-SCALES-1.4 - Nice domain

With `nice`, the scale shall extend its domain outward to the nearest multiples of its tick step, keeping the domain's direction, so the first and last ticks sit at the ends of the range. An endpoint shall stay unchanged if rounding it outward would overflow to infinity.

Implementation: `src/utils/linear-scale.ts`
Verification: `src/utils/linear-scale.test.ts`

### UIC-SCALES-1.5 - Labels

`format(value)` and the tick labels shall write numbers for `locale` (the runtime's by default) with exactly as many decimals as the tick step has (`0.0`, `0.2`, … for a step of 0.2). Steps requiring more than 100 decimal places shall use scientific notation instead of exceeding fixed-precision formatting limits. `formatOptions` (`Intl.NumberFormatOptions`, such as a percent or a unit) replaces that default.

Implementation: `src/utils/linear-scale.ts`
Verification: `src/utils/linear-scale.test.ts`

## UIC-SCALES-2 - Time scale

### UIC-SCALES-2.1 - Mapping

`createTimeScale({ domain, range })` shall take its domain and values as ISO 8601 texts and map them to positions linearly in elapsed time. A date (`2026-03-01`) stands for its first instant, a date-time with an offset or a zone for that instant, and a floating date-time for that wall time, all read in `timeZone` (an IANA name; the runtime's zone by default). `invert` returns the instant at a position as an ISO 8601 date-time in UTC (`2026-03-01T12:00:00.000Z`), and `mapInstant` maps an instant in epoch milliseconds, for a caller that has read its values already. A date-time ending in `Z` or a `±hh:mm` offset is read with plain arithmetic, to the instant the zone conversion gives, without the conversion.

Implementation: `src/utils/time-scale.ts`, `src/utils/read-time-instant.ts`, `src/primitives/date-values.ts`
Verification: `src/utils/time-scale.test.ts`, `src/utils/read-time-instant.test.ts`

### UIC-SCALES-2.2 - Truthful edges

A value that is not an ISO 8601 date or date-time shall map to `NaN` and format as empty text. When an end of the domain is not one, every value maps to `NaN`, there are no ticks, and `invert` returns empty text, as it does for a position outside the representable date range or one that is not a finite number.

Implementation: `src/utils/time-scale.ts`
Verification: `src/utils/time-scale.test.ts`

### UIC-SCALES-2.3 - Calendar ticks

`ticks({ unit })` shall return the starts of the calendar days, weeks, months, quarters (January, April, July, October) or years that fall inside the domain, as `YYYY-MM-DD` dates in increasing order, each positioned at midnight in the scale's time zone, so ticks stay on calendar boundaries across daylight saving changes. Weeks start on `firstDayOfWeek` (`sun` to `sat`) when given, else on the first day of the week of `locale`. Tick generation shall stop at the supported calendar limit without repeating dates or emitting a clamped date between unit boundaries. `ticks({ unit: 'hour' })`, `ticks({ unit: 'minute' })` and `ticks({ unit: 'second' })` return the whole local hours, minutes or seconds inside the domain instead, as ISO 8601 date-times in UTC. Skipped clock boundaries produce no tick and a repeated boundary produces one tick per occurrence inside the domain. Labels name the date in the locale's language and in the locale's own calendar, or in the Gregorian calendar where that calendar has other months ([UIC-PERIOD-FIELD-1.1](PERIOD-FIELD.md#uic-period-field-11---value)), so `fa-IR` names the month that starts on 1 March as March, not Esfand.

Implementation: `src/utils/time-scale.ts`
Verification: `src/utils/time-scale.test.ts`, `e2e/chart-sparkline.spec.ts`

### UIC-SCALES-2.4 - Choosing a unit

Without `unit`, `ticks` shall use the smallest of day, week, month, quarter and year whose actual calendar boundaries inside the domain number at least one and at most `count` (8 by default); a unit with no boundary inside the domain never fits. When even years are too many, it ticks every n years, at multiples of n, with n the smallest step that fits. A domain with a date-time at either end that holds fewer than three day boundaries ticks the clock instead: the smallest of 1, 5, 15 and 30 seconds, 1, 5, 15 and 30 minutes and 1, 2, 3, 6 and 12 hours whose ticks number at most `count`, at multiples of the step on the clock of the scale's time zone (every 15 minutes from the hour, every 6 hours from midnight), as ISO 8601 date-times in UTC. When no unit or step has between one and `count` ticks inside the domain (a work week asked for one to four ticks), it keeps every k-th tick of the coarsest unit or step that has any, from the first, with k the smallest number that leaves at most `count`, so a narrow axis is never left without ticks. A domain that holds no whole second, such as a single instant with a fraction, ticks at its start. Clock ticks are thinned only for a domain that holds no local midnight: one that holds one ticks at midnights (thinned the same way when they are too many), since thinned clock ticks can land on one time of day each and would all read alike ("12:00 PM" on every tick). A domain of dates alone keeps calendar ticks.

Implementation: `src/utils/time-scale.ts`, `src/utils/time-scale-clock.ts`
Verification: `src/utils/time-scale.test.ts`, `src/components/chart/line-geometry.test.ts`, `e2e/chart-sparkline.spec.ts`, `e2e/chart.spec.ts`

### UIC-SCALES-2.5 - Labels

`format(value, unit)` and the tick labels shall write dates in the scale's time zone for `locale`: the month and day for days and weeks (`Mar 5`), the month and year for months and quarters (`Apr 2026`), the year for years, the time of day for hours and minutes (`10:15 AM`), and with its seconds for seconds (`10:15:30 AM`). Clock ticks that `ticks` chose for a domain over more than one local day say which day they are in: the first adds its date (`Oct 31, 12:00 PM`) and one at a midnight is labelled as a day (`Nov 1`). A time that occurs twice as the clocks go back names its zone, so the two read apart (`1:00 AM EDT`, `1:00 AM EST`).

Implementation: `src/utils/time-scale.ts`
Verification: `src/utils/time-scale.test.ts`

### UIC-SCALES-2.6 - Calendar units

`floorToTimeUnit(date, unit, { locale, firstDayOfWeek })` shall return the first day of the day, week, month, quarter or year holding a `YYYY-MM-DD` date (weeks starting on `firstDayOfWeek` when given, else on the first day of the week of `locale`), and `addTimeUnits(date, unit, count)` the date moved by a whole number of those units, forward or back, a day past the end of the target month clamping to its last day (January 31 plus one month is February 28). Both return `YYYY-MM-DD` dates, and empty text for a text that is not a date or a count that is not a finite number. [Timeline](TIMELINE.md) steps and pads its range with them.

Implementation: `src/utils/time-scale.ts`
Verification: `src/utils/time-scale.test.ts`

## UIC-SCALES-3 - Band scale

### UIC-SCALES-3.1 - Bands

`createBandScale({ domain, range, padding })` shall split the range into one equal step per category of the domain, in order, each holding a band `padding` of a step shorter (0.2 by default, kept between 0 and 1) and centred in its step, so half the padding sits at each outer edge. `map(category)` returns where the category's band starts, at its lower position, and the scale exposes its `step` and `bandwidth`. Reversed ends of the range lay the bands out from the second end. [Bar Chart](CHART.md) lays its bars out with it.

Implementation: `src/utils/band-scale.ts`
Verification: `src/utils/band-scale.test.ts`

### UIC-SCALES-3.2 - Ticks

`ticks()` shall return one tick per category, positioned at the middle of its band and labelled with the category.

Implementation: `src/utils/band-scale.ts`
Verification: `src/utils/band-scale.test.ts`

### UIC-SCALES-3.3 - Truthful edges

A category that is not in the domain shall map to `NaN`; a repeated category keeps its first band; finite range ends produce the band positions even when the full span overflows (an individual step or bandwidth too large to represent reads as infinity); an end of the range that is not a finite number reads as 0; an empty domain has a step and bandwidth of 0 and no ticks.

Implementation: `src/utils/band-scale.ts`
Verification: `src/utils/band-scale.test.ts`
