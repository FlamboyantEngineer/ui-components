---
'@flamboyantengineer/ui-components': minor
---

`defaultHtmlPolicy` keeps no `class`, so stored content cannot use the host page's classes. `HtmlPolicy` takes `classes`, the class names content may use (exact or a `prefix-*`); a policy that lists `class` in `attributes` still keeps any name but the library's hooks.
