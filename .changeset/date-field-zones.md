---
'@flamboyantengineer/ui-components': minor
---

`timeZone` means one thing in every date field: the zone the field reads the clock and offset texts in. `DateTimeField` writes zoned values only with the new `valueKind="zoned"` (default `floating`); a floating `DateTimeField` with `timeZone` now reads Today, Now and offset texts in that zone. `RelativeDateField` drops `getNow`: it reads the provider's clock (`UiProvider` `getNow`), as every other date field does.
