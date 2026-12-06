---
'@flamboyantengineer/ui-components': minor
---

`defaultHtmlPolicy` no longer keeps `data-*` attributes: markup from another writer cannot carry the data attributes the library and host scripts find elements by. A host whose content carries some lists them in its policy (`attributes: [...defaultHtmlPolicy.attributes, 'data-person']`).
