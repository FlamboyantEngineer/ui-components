---
'@flamboyantengineer/ui-components': patch
---

Fields save the text they show when the reader leaves, also after a filter, a length cap or an owner refused the last edit. The clear keys of color, cascader and period fields, and F2 in trees, tabs, tags inputs and inline edits, leave chords with Ctrl, Alt or Command to the system and the page.

Searchable lists (menu, command palette, select, tree select, transfer list, facet list, chat list and chat history) announce that nothing matches to a screen reader.

Disclosures, and the sections, chat parts and navigation built on them, settle at the right height when they are hidden or closed again while they slide.

Dock panels keep the scroll position of a pane that moves while hidden, and an overflowing pane without controls can be scrolled from the keyboard.

Trees keep focus when Collapse all hides the focused row, offer Expand all only while a shown branch is closed, and cascade a choice to the enabled rows under a disabled one.

Tabs report a selection once when a removed or unknown selected tab is replaced.

A tag group, tags input or multiple date field with only disabled tags is no longer a tab stop.

Segmented choices pick the segment an arrow key reaches, also when two ids read the same.

The rich text editor styles `_…_` and `` `…` `` typed beside punctuation, keeps its block handle beside its block when the text rewraps, and no longer lets the browser open a file dropped on it. Message composers and disabled uploads refuse files the same way. The format toolbar keeps `tel:` and `sms:` links as written.

Emoji pickers, reaction bars and chat questions download less: their fixed tabs no longer bring in the tab menus, renaming and reordering.

The reference and shadcn/ui stylesheets tell chosen rows, inserted words and annotations apart in forced colors, show read-only fields and the focused line tab in the shadcn/ui flavor, and draw cut previous values, avatar counts, invalid conditions and stacked descriptions whole.
