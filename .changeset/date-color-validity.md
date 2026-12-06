---
'@flamboyantengineer/ui-components': patch
---

Date and color field issues carry their `validity`, as number and text field issues do: unreadable or incomplete values `badInput`, values before or after the bounds `rangeUnderflow` and `rangeOverflow`, unavailable dates and too many dates `customError`. A `renderMessage` that words messages by validity now works on these fields too.
