---
'@flamboyantengineer/ui-components': minor
---

`PdfViewer`: a viewer that React `Activity` hides and shows again no longer takes the application down by drawing from the document that hiding destroyed. It opens the document again and returns to the reader's place, find's current match included, and an engine that throws as a page starts to draw shows that page's failure.

Screen readers now read status messages they used to skip because the message arrived together with its live region: "No results" in `CharacterGrid`, `EmojiPicker` and the settings view, the waiting and empty lines of `CompletionList`, "Loading" and "The search failed" in the open lists of `SelectField`, `Combobox`, `AssetPicker` and the filter chips, the levels of `CascaderField`, each image `MediaViewer` loads, a dialog's `status` and the card of a `LoadingRegion`. The live region is now on the page before its text, as a `role="status"` element around the message, and a pending chat question announces itself a frame after it appears.

`CalendarView`: an event moved or resized earlier passes the hour the clocks skip in spring instead of jumping back to the time after it, and a locale that counts years in Japanese eras shows whole months where an era begins inside one (January 1989).

`LinkedLineChart`: a value-axis mark follows a finger instead of scrolling the page.

`PdfViewer`: a text selection made by touch is reported through `onSelectionChange` once it rests for 300 ms.

`SearchSnippet`: takes its direction from its text, so its parts keep their order on a page that reads the other way. Right-to-left text is marked `dir="rtl"`, which a stylesheet can select.

`useShortcut` and `CommandPalette`: a chord held down keeps its repeats from the browser, so Ctrl+S no longer opens the Save page dialog, nor Ctrl+K the address bar, after the shortcut ran.

`LinkedLineChart`: the position editor reads and opens with numbers in the reader's locale (`0,75`, `1.240` in German), and deleting a cursor or a differential hands focus to the next mark instead of dropping it to the page. Delete held down removes one mark.

`ToastRegion`: a toast under the finger that swipes it no longer runs out, and a settled `promise` toast keeps its success or danger tone where the content gives `tone: undefined`.

`SearchPane` and `CodeEditor`: Ctrl+Shift+F, Ctrl+Alt+F and the like go to the application instead of opening find, and the closed replace toggle of the search pane points towards the text on a right-to-left page.

`ScrollRegion`, `Table` and other measuring components measure again when a web font arrives late.

`TimeZoneField`: keeps its shown zone known when the host changes `defaultValue` or `committedValue`, and no longer grows as the pointer passes over it and the full zone list arrives.

`PdfViewer` and `RedlineCompare`: the sidebar, fit and resolved toggles say that they are not pressed as well as that they are. Two quick notches of Ctrl and the wheel over a PDF zoom two levels.

`ScatterChart`: a repeated observation id no longer stretches the axes, and its first observation is always the one drawn.

`Chat` and `LinkedLineChart`: the file names in a message excerpt and the channels of a shared axis are joined as the locale joins a list.

`BarChart` and `LineChart`: the labels of reference lines and bands stand over the values in their own `ui-chart__reference-labels` group instead of behind the bars. A stylesheet that reached a label through `ui-chart__reference` reads the same data attributes on the label itself. On touch, each tap on a bar or point shows its tooltip.
