---
'@flamboyantengineer/ui-components': minor
---

`TagGroup` tags cost about what bare React Aria tags cost. A tag no longer renders when the reader switches between keys and pointer, a parent render with the same props renders no tag, and the remove button is a light button with the same element, hooks and name. The new provider string `removeTagDescription` ("Press Delete to remove tag.") describes a removable tag while the keyboard holds focus on it, instead of every removable tag while the keyboard is in use.
