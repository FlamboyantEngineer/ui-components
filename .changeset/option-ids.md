---
'@flamboyantengineer/ui-components': minor
---

One option shape across the choice controls: a `SegmentedChoice` option is `{ id, label, ... }` (was `{ value, label, ... }`), as in the pickers. `SegmentedChoice` and `ChoiceGroup` values are built on `Key`: a numeric id or `Choice` value is reported as a number and submitted as text. `SegmentedChoice` infers its key type from its options (`SegmentedChoiceOption<K>`, `SegmentedChoiceProps<M, K>`).
