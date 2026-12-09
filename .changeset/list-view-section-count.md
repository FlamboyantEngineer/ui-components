---
'@flamboyantengineer/ui-components': minor
---

ListView: `getSectionItems` gives the rows of the section each item draws, so a long sectioned list virtualizes by itself above 100 rows. Any `items` collection that can be read again, such as a Set, is now counted too; a one-shot iterator is not.
