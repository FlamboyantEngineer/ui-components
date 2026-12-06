---
'@flamboyantengineer/ui-components': minor
---

`AvatarGroup` names its two press behaviours by what they do: `showsList` (replacing `action="list"`, hook `data-shows-list` replacing `data-action`) makes the group a button that lists everyone, and `onPersonAction(id)` (replacing `onAction`) makes each avatar pressable. `AvatarGroupAction` is removed. `AvatarGroupProps` is now a union of `AvatarGroupManagedProps` (`people`) and `AvatarGroupComposedProps` (`children`), so the composed form no longer accepts managed options it ignored.
