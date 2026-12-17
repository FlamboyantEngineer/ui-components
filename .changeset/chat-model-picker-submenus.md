---
'@flamboyantengineer/ui-components': minor
---

`ChatModelPicker` gains an assistant-app layout and more ways to describe its choices. `menuStyle="submenus"` lists the common models alone, then an Effort item showing the current effort and a More models item (models with `group: 'more'`), each opening a submenu; an assistant chat (`preset="assistant"`) uses it by default. `effortDisplay="slider"` picks the effort along a slider in the menu's popover. `order` reorders the models, effort and More models parts. Models and efforts take `chips` (replacing the model's `badge`: pass `chips: [{ label, tone }]`), models a `shortcut`, and `modelsInfo`, `effortInfo` and `moreModelsInfo` lead each part with info text. `MenuSection` takes a `description`, info text drawn in its heading.
