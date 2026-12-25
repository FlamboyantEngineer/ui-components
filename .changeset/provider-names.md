---
'@flamboyantengineer/ui-components': minor
---

Provider hooks follow `use<Thing>`: `useUiStrings` is `useStrings` and `useUiStorage` is `useStorage`. `UiProviderProps.icons` is `glyphs`, and `PersistCodec` is `PersistentStateCodec`. The testing helpers choose with one verb: `selectOption` is `chooseOption`, `pickComboboxOption` is `chooseComboboxOption` (its `ComboboxPick` argument type is `ComboboxChoice`), and `pickDate` is `typeDate`.
