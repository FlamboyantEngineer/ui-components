---
'@flamboyantengineer/ui-components': minor
---

Fields, pickers and forms (review 7, slice B):

- Number fields read grouped and unit text in more locales (`'` and `’` as one group sign, any space as a space group, a group sign after the decimal refused, plural unit affixes), and an empty field submits an empty form value in every format.
- `MaskedTextField` refuses a deletion across literals that would drop typed characters.
- `ComboboxField`: clearing custom text empties the value, removing the last chip returns focus to the input, duplicate values are dropped, leaving the field no longer reports the value it already holds, and opening or closing the list draws no option again.
- `TransferList` drops duplicate chosen values.
- `CascaderField` keeps its loaded children when `loadChildren` changes identity; a hidden (`Activity`) cascader, dialog or inline edit no longer stays busy after its work was cancelled. `useLifetimeSignal` takes an `onEnd` callback.
- Date and time values with any ISO offset (`+hh`, `+hhmm`, `+hh:mm`, negative offsets) read the right instant; `readAbsoluteInstant` is exported.
- `DateTimeField`, `PeriodField` and `RelativeDateField` report no change when the held value is picked again.
- `RelativeDateField`: "Last n days" and "Next n days" cover exactly n days with today; presets whose amount is not a safe integer are dropped with a development warning.
- `ColorField` reads bare fractions, percent RGB and unsigned HSL/HSB channels, and stores HSL/HSB rounded to two decimals.
- `Form` renders a plain `form` and gives its fields stable form contexts, so its own render draws no field; it no longer renders React Aria's `Form` (no `react-aria-Form` class).
- `TagsInput` and `DashboardGrid` draw only the tag or tile that changed.
