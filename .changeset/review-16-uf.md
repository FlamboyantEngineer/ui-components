---
'@flamboyantengineer/ui-components': patch
---

Toast: the outcome of a long task shows even when twenty newer notices are waiting, since a queue drops the toasts with the oldest messages first; an update counts as a new message.

Toast, Context Menu and State Machine View: a corrected system clock no longer keeps a toast on screen, or right clicks without a menu, for as long as the correction.

Text Match: a match on a Hangul syllable written as separate jamo takes in the tone mark after it.

Timeline, Wizard, Step List Editor, Condition Builder and Split Tabs: when the host moves or removes what the reader stands on, focus moves to its new place or its neighbour instead of the top of the page.

Calendar View: an event stepped with the arrow keys keeps focus in React's StrictMode too.

PDF Viewer: find matches a letter whether the document writes it composed or with combining marks, and never stops before an accent; with "Any accent" a dotless `ı` is an `i`. Pinch zoom works with a `zoomLevels` array written in the JSX.

Carousel: after a touch swipe, the next key press on a button in a slide presses it.

Board: moving, collapsing or dragging draws again only the cards it changes. A card's content is drawn from its item, whether its column is collapsed and `renderCard`; content that reads anything else needs a new `renderCard`.

Merge View, Text Field and Message Composer: a growing text area is measured once when it mounts, and the editors of a merge are measured together, so a merge with hundreds of conflicts opens in a fraction of the time.

File Upload and File Field: a progress report draws again only the file it is about.

Calendar View: a drag draws the calendar again only when the event would land somewhere else.

Media Viewer: a step draws again only the thumbnails whose current mark changes.

Redline Compare: a block with thousands of marks compares faster.
