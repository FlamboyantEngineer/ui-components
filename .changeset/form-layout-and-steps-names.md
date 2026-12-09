---
'@flamboyantengineer/ui-components': minor
---

`FormLayoutDesigner` takes `selectedKey` and `defaultSelectedKey` (was `selectedId` and `defaultSelectedId`), and palette entries are identified by `id` (was `key`). The inspector's `update` takes a patch (`FormLayoutNodePatch`) that can never change the node's id, and refuses a type or children the node's place does not accept. `StepsItem.status` no longer takes `current`: `currentKey` alone makes a step current (new `StepsItemStatus`), so the step drawn current is always the one announced.
