---
'@flamboyantengineer/ui-components': minor
---

`TagsInput` refuses a tag that differs from one it holds only in case or accents (“pear” after “Pear”), compared by the provider locale's collator. The new `duplicateMatch="exact"` prop compares identical text only, as before. The delimiter pattern is built once per set of delimiters instead of on every key.
