---
'@flamboyantengineer/ui-components': patch
---

`CardGrid` follows selected and disabled key sets that the host changes in place.

`Tabs` keep a stop for the Tab key when the first enabled tab arrives late, scroll to the selected tab after a view was hidden and under React Strict Mode, keep the "more" menu beside inline actions under an enlarged ancestor, and leave a name the host changed alone when an untouched name field closes.

`DockPanel` and `SplitTabs` keep a pane's scroll position when it moves between its places, and `DockPanel` keeps its frames loaded where the browser can move them.

`ToolbarRow`, `ActionRow` and `DockPanel` bring a focused tool into view under an enlarged ancestor.

A menu or select opened inside a `NavigationMenu` panel no longer closes the panel.

`Drawer` finishes opening and closing in browsers without the `scrollend` event, and moves focus on when what opened it is gone. `CommandPalette` does the same with its opener.

A popover, tooltip, dialog or `Disclosure` whose animation is cancelled, such as by hiding the part of the page it is in, settles as if the animation had ended.

Dialogs take their initial focus under React Strict Mode.

The meter's default best value stays finite for the widest ranges.

The wheel over a `ScrollOverview` scrolls its container.

`SettingsDialog`'s Back button points right in right-to-left text.

Context menus and submenus that open to the left stay beside their anchor on a page with reserved scrollbar space.

A `Tooltip` leaves the accessibility tree when focus leaves a toolbar.

A single-letter shortcut answers right after Space selected a row.

`Infinity`, and delays longer than a browser timer takes, are waited out by `targetTimeout`, `readyTimeout`, `sequenceTimeout`, `hideSavedAfter`, `feedbackDuration`, `scrollbarHideDelay` and the hover delays of `HoverCard`, `Popover` and `NavigationMenu`.
