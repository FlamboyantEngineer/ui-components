---
'@flamboyantengineer/ui-components': minor
---

Overlays and core, after a review:

- **Memory**: a screen that leaves the page while one of its buttons is still changing color is freed. A row that goes away while it is dragged by keyboard gives the page back.
- **Dialog**: a non-modal or kept dialog stays open when its own buttons are pressed, and an overlay opened from a non-modal dialog closes on a press or Escape in that dialog. Control+Enter inside a control that opens something is left to the dialog's primary action. A dialog, sheet, drawer or command palette opened from a popover covers it. A hosted dialog opens once content that waits for data has it.
- **Popover, menu and other floating surfaces**: they open beside their trigger on a zoomed page, get their full room above a dock panel on a scrolled page, and open from a mouse press in a shadow root. When the opener is gone or disabled as the overlay closes, focus moves to its neighbor, also in another window's document. Presses on a surface that is fading out do nothing.
- **Menu**: the new `isExternal` on menu items and entries opens a link in a new tab with a safe `rel`, an arrow and words for screen readers. A message reference's link uses it.
- **Combobox**: its options are exposed to screen readers inside a `PortalContainerProvider` host.
- **Hover card**: the first Escape closes a hover card in an overlay, the next one the overlay.
- **Toast**: a queue holds at most 20 passing toasts, polite toasts are announced while a modal dialog is open, and a promise toast settles when its content function throws.
- **Provider**: `locale` accepts `en_US`; an empty or unknown `locale` or `timeZone` falls back to the outer one, with a warning in development. Persisted state survives a React `Activity` hiding and showing it.
- **Calendar and timeline**: today moves on at midnight on a page left open.
- **Relative time**: it follows a clock that moves in steps and recovers after the device's clock is set back.
- **Chat**: the reader's sending options are shared by the chats on a page, announcements continue after the clock is set back, and the summary of a group of steps tells calls that did not succeed apart ("Read a file, 1 step not done"). `ChatSteps` takes their number as `undoneCount`, and the text key is `chatStepsUndone`.
