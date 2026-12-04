---
'@flamboyantengineer/ui-components': minor
---

`MaskedTextField` no longer cuts text to fit its mask. A key typed into a full mask without a selection changes nothing, and a paste or a drop with more accepted characters than the free slots is refused whole and shows the new provider string `maskTooLong` in place of the description until the next edit. Decimal digits of every script (Arabic-Indic, full-width, Devanagari) read as ASCII digits, and Delete keeps the caret after a separator.
