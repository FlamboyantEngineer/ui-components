---
'@flamboyantengineer/ui-components': minor
---

`DateTimeField` steps a zoned date across a clock change without moving its time, completes the entry on Enter as leaving the field does, takes AM and PM typed in every locale (Korean, Japanese and Hungarian among them), writes the hours of its time columns as the locale's segments do, and marks and names the provider's today. `MultiDateField` and `RelativeDateField` mark the same today.

`SelectField`, `Combobox`, `Menu` and `CommandPalette` find a label by its plain letters in every locale. A tree select's Escape closes only a row's menu, and Down from its search reaches the first row of a tree scrolled away.

`Dialog`, `FileUpload` and `Tree` keep a running action, file check, rename or branch load through a Suspense fallback.

`TreeCompare` points a moved row's arrow at the other column right to left. `CardGrid` publishes `data-virtualized` while it draws only the cards in view.

`FilterBar` closes a filter's editor for good when the host removes that filter or the bar locks.

`Outline` tracks the scroll again after it was hidden just after an entry was followed. `CharacterGrid` previews only characters it shows. `TagsInput` shows no placeholder while it is read-only or disabled.

`PropertyScope` says once that nothing matches rather than the whole sentence after every key, and `AssetPicker` says once that it loads. `EmptyState` takes `role="presentation"` where a region beside it speaks for it.

Memoized components are marked as free of side effects, so a bundle of `MultiDateField` or `RelativeDateField` leaves the date-time field out, and components that only draw a text field no longer bring its completion list along.

The stylesheets draw one error and one focus frame on every field of the shadcn/ui flavor, show invalid switches, disabled tree rows and inline text fields, the option the keyboard is on, and pressed and current list rows under the pointer, keep read-only switches dashed in forced colors, stop virtualized lists scrolling sideways, and mirror one-sided paddings and corners right to left.
