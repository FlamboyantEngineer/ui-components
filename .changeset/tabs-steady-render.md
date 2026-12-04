---
'@flamboyantengineer/ui-components': patch
---

`Tabs` drawn again by its parent with equal props no longer draws every tab again: the tabs read React Aria's list state only when something they show changes, and a `TabsTrigger` label made of text pieces (`Tab {name}`) counts as unchanged. A parent render of 200 tabs went from about 45 ms to 12 ms.
