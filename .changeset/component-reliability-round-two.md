---
'@flamboyantengineer/ui-components': minor
---

`DateTimeField` and shared date form inputs now submit canonical values even before the first edit. The field’s value kind, time zone and granularity determine the submitted and validated text. Time choices respect fractional limits and repeated hours during daylight saving transitions.

`UnsavedChangesGuard` limits Discard to editors dirty at confirmation, including nested editors. Newly dirty editors require another decision. Clean updates skip the full registry scan.

`PeoplePicker` forgets learned records when `searchKey` changes. Labels from `knownPeople` remain available across sources. `AssetPicker` requires a fresh choice in a new folder. Retained searches and accepted composer drafts resume correctly when revealed. Controlled composers read the current saved draft when control ends.

Forms expose Retry immediately when an unavailable check blocks submission. Chat respects read receipt settings and loading boundaries, clears stale announcements when conversations change and uses consistent attachment status across drafts and queued edits.

Tree renames, lazy loads, menus and filtered selections follow the current items. Tabs keep inactive mounted panels hidden and closing a linked tab leaves the route alone.

Dock and split panels cancel stale gestures, restore collapsed panes and preserve committed layout settings. Navigation rails keep the last controlled value on release without a storage key. Popovers track replacement anchors. Canvas and media controls preserve zoom, selection and focus through batched commands and image refreshes.
