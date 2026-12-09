---
'@flamboyantengineer/ui-components': minor
---

Built-in and host messages pick plural forms and list words by the language they are written in, not by the formatting locale, so English text reads "21 more items" in a Russian or French browser. `UiProvider`'s `translation` carries the messages with their language (`en` by default); `locale` formats the numbers. `formatMessage` takes `{ language, locale }` to set them apart. Outside every provider, `useLocale()` returns React Aria's locale, which the components format in.
