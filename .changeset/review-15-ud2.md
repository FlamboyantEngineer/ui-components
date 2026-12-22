---
'@flamboyantengineer/ui-components': minor
---

Fixes from a review of tabs, split views, settings, dock panel, navigation rail, carousel, badge and shortcuts.

**Tabs.** Backspace, Delete, F2 and the reorder keys pressed in a popover, dialog or menu opened from a tab list edit there and no longer close, rename or move a tab. A tab that closes while focus is in its panel hands focus to the tab selected in its place. The name field covers its tab under a scaled or zoomed ancestor, and a list that was hidden scrolls its selected tab into view once shown.

**Split Tabs.** Splitting a view, folding it back or closing its neighbour keeps the panels that stay, with their typed text, focus and scroll positions. Each view sits in a `ui-split-tabs__view` element held by a `ui-split-tabs__slot`, which a stylesheet gives the full width and height. Closing the last tab of a view moves focus to the neighbouring view, or to the empty view that stays. Rows of ten or more views can be resized, and two surfaces with one layout no longer repeat element ids.

**Split View.** A size that is not a finite number reads as the pane's starting size, so its separator works.

**Settings Dialog and Settings View.** Several values written in one event are all kept, also from a control that writes late. A save that settles closes the dialog only if the same opening still shows what was sent, and a draft ends with its opening. Each page opens fresh and from its top; in a narrow view focus moves to its heading; the tree opens the branches above a section the host selects.

**Dock Panel.** `DockPanelUserAppearance` is a menu section of three radio items the arrow keys reach. Place it beside the menu's other sections, no longer as a section's `title`; the `ui-dock-panel-user-appearance__modes` hook is gone.

**Carousel and Navigation Rail.** Keys and drags in an overlay opened from a slide or from the rail stay with the overlay.

**Badge.** A screen that closed is no longer kept in memory by the badges it held.

**Shortcuts.** An open menu, select list or modal popover holds the page's shortcuts back, and the letters of a word typed to find an item in a list, tree or grid trigger none.
