# Drag interactions

Internal helpers share pointer ownership, capture cleanup, native drag arming, item drop validation and drop-side geometry across the library. Components keep their own movement calculations, thresholds and commit policies. Collection reordering continues to use React Aria through the primitives.

## UIC-DRAG-INTERACTIONS-1 - Captured gestures

### UIC-DRAG-INTERACTIONS-1.1 - Starting

`usePointerDrag` shall start from a primary pointer only when enabled and its start callback returns gesture data. Only the primary button, touch or pen contact starts a gesture. A refused press shall produce no move or end callbacks. A press outside the element's own DOM, in a dialog, popover or menu that its content rendered through a portal, shall start nothing and reach that overlay untouched.

Implementation: `src/utils/use-pointer-drag.ts`
Verification: `src/utils/use-pointer-drag.test.tsx`

### UIC-DRAG-INTERACTIONS-1.2 - Pointer ownership

Only one pointer may own a gesture. Another pointer's press, move, release or cancellation shall not replace or finish it.

Implementation: `src/utils/use-pointer-drag.ts`
Verification: `src/utils/use-pointer-drag.test.tsx`

### UIC-DRAG-INTERACTIONS-1.3 - Ending

Release shall finish a gesture once; cancellation and the element's own lost capture shall finish it once as cancelled; a child's lost capture, which a touch reports when the element takes over the capture of what it started on, ends nothing. Ending shall clear ownership before releasing capture, so a subsequent lost-capture event has no effect. Unmount or changing `isDisabled` to true shall release capture and abandon the gesture without an end callback. Disabling shall call the latest `onCancel` with the starting data once, after clearing ownership and capture, so a component can clear its preview; unmount shall call no callback. Re-enabling shall require a new press rather than resuming that gesture.

A gesture whose release its element never sees, because it holds no capture and the pointer was released outside it, shall not live on: the element's document hearing that pointer's release or cancellation abandons it with `onCancel`, a mouse or pen move for it with no button pressed finishes it as cancelled, and a new primary press finishes it as cancelled and starts a new gesture. A later move over the element with the button up therefore never continues it, and the next press is never refused.

Changing a gesture's `resetKey` shall abandon it through the same cancellation cleanup, while allowing new presses in the new mode. A shared selection and editing surface uses this to discard an edit when its mode changes while keeping viewing gestures available.

Implementation: `src/utils/use-pointer-drag.ts`, `src/utils/pointer-drag.ts`
Verification: `src/utils/use-pointer-drag.test.tsx`

### UIC-DRAG-INTERACTIONS-1.4 - Deferred capture

A gesture may defer capture until its own threshold is crossed. Deferred capture shall have the same release and unmount cleanup as immediate capture.

Implementation: `src/utils/use-pointer-drag.ts`, `src/utils/pointer-drag.ts`
Verification: `src/utils/use-pointer-drag.test.tsx`

### UIC-DRAG-INTERACTIONS-1.5 - Current callbacks

An active gesture shall keep its starting data while invoking the callbacks from the latest render.

Implementation: `src/utils/use-pointer-drag.ts`
Verification: `src/utils/use-pointer-drag.test.tsx`

### UIC-DRAG-INTERACTIONS-1.6 - No text selection

While a gesture is active, the document shall start no text selection (`selectstart` is prevented until the gesture ends), so a drag that passes over text selects none of it and the browser's selection auto-scroll never moves the page under the drag. Selection works again once the gesture ends.

Implementation: `src/utils/use-pointer-drag.ts`
Verification: `src/utils/use-pointer-drag.test.tsx`

### UIC-DRAG-INTERACTIONS-1.7 - Escape

While its component says a gesture is a drag rather than a press (`cancelsOnEscape`), Escape shall abandon it through the same cancellation cleanup, wherever focus is, and reach nothing else in the page, so a dialog around the element stays open. The release that follows it clicks nothing in the element. Before the press has become a drag, and once the drag is over, Escape is the page's. Calendar events, timeline items, dashboard tiles, a diagram's nodes, connections, marquee and pan, a chart's drags, a carousel's and a toast's swipe, a static table's column resizers and split separators drag this way.

Implementation: `src/utils/use-pointer-drag.ts`
Verification: `src/utils/use-pointer-drag.test.tsx`, `src/utils/pointer-drag-escape.test.tsx`

## UIC-DRAG-INTERACTIONS-2 - Native drag and drop

### UIC-DRAG-INTERACTIONS-2.1 - Arming

`armElementDrag` shall make an element draggable until pointer release or native drag end, and clean up an earlier arming of the same element. A native drag cancels its pointer stream as it starts, before or after `dragstart`, so pointer cancellation disarms the element, removing its listeners, only when the task that cancelled passes without the element's `dragstart`; once its drag has started, the element stays armed until `dragend`. An element removed while armed is disarmed the same way. `holdElementDrag` does the opposite for a press in a control: it takes `draggable` off the elements between the press and the collection until the press ends or is cancelled ([UIC-DRAG-HANDLE-2.3](DRAG-HANDLE.md#uic-drag-handle-23---text-controls-and-resizers-in-draggable-rows)).

Implementation: `src/utils/pointer-drag.ts`
Verification: `src/utils/pointer-drag.test.tsx`

### UIC-DRAG-INTERACTIONS-2.2 - Uncaptured release

An uncaptured gesture shall listen in its element's own document, ignore a different pointer when an ID is supplied, and remove its release and cancellation listeners when it ends or its cleanup is called. Cancellation shall remain distinct from release.

Implementation: `src/utils/pointer-drag.ts`
Verification: `src/utils/pointer-drag.test.tsx`

### UIC-DRAG-INTERACTIONS-2.3 - Item moves

Tabs, board columns, editor steps and table columns shall share one native item drag implementation. It shall advertise a move and its media type, record and clear the dragged key, validate each landing against the latest move resolver, publish the accepted move's position, clear it on exit or drop, and report only accepted drops. A disabled tab may remain a drop target. The before and after halves shall follow orientation and reading direction.

Implementation: `src/utils/use-item-drag.ts`, `src/utils/pointer-drag.ts`, `src/utils/use-drag-type.ts`
Verification: `src/components/tabs/tab-reorder.test.tsx`, `src/components/board/board.test.tsx`, `src/components/step-list-editor/step-list-editor.test.tsx`, `src/components/table/use-column-reorder.test.tsx`

## UIC-DRAG-INTERACTIONS-3 - Keyboard and screen reader drags

### UIC-DRAG-INTERACTIONS-3.1 - A dragged item that leaves the page

While an item is dragged with the keyboard or a screen reader, everything but the drop targets is inert and the page takes no press or key. When the dragged item leaves the page during such a drag, because it was deleted, its collection was taken away or the page changed, the drag shall be cancelled as Escape cancels it: the rest of the page is reachable again at once and nothing is moved. This holds for the rows of List view, Tree and Table, for board cards and columns, and for every other item that starts a drag from the keyboard. An item that only moves within the page keeps its drag.

Implementation: `src/primitives/drag-and-drop.ts`
Verification: `src/utils/use-collection-drag-and-drop.test.tsx`

### UIC-DRAG-INTERACTIONS-3.2 - Keyboard drags in another window

A keyboard drag started in a same-origin frame or a popup window shall hear the keys of that window: the arrow keys move it, Enter drops it and Escape cancels it there as they do in the page, and the page is reachable again once it ended. React Aria 3.53 hears the keys on the script's document only; the primitives hand it those of the window the drag started in until it does.

Implementation: `src/primitives/drag-and-drop.ts`
Verification: `e2e/portal-window.spec.ts`
