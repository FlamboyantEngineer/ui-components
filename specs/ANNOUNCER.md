# Announcer

`Announcer` gives the components inside it a way to speak to screen readers without moving focus: `useAnnounce()` returns `announce(text, { politeness })`, which reads the text through one of the announcer's two visually hidden live regions. Each announcer serves its own subtree, so a page can scope announcements per editor or panel, and no global singleton is involved. Components that own a status in view, such as [Save Status](SAVE-STATUS.md), keep their own live regions; `Announcer` is for events that leave nothing on screen to read, such as an item moved, a change undone or a connection lost.

## UIC-ANNOUNCER-1 - Announcements

### UIC-ANNOUNCER-1.1 - Live regions

`Announcer` shall render its `children`, then a [Visually Hidden](VISUALLY-HIDDEN.md) `ui-announcer` element holding two live regions, present from the first render so the first announcement is read: `ui-announcer__polite` with `role="status"` and `aria-live="polite"`, and `ui-announcer__assertive` with `role="alert"` and `aria-live="assertive"`, each message inside a region its own `ui-announcer__message` element with `aria-atomic="true"`. The root takes the caller's `ref`, `className`, `id` and `data-*` attributes.

Implementation: `src/components/announcer/announcer.tsx`
Verification: `src/components/announcer/announcer.test.tsx`, `e2e/announcer.spec.ts`

### UIC-ANNOUNCER-1.2 - Politeness

`announce(text, { politeness })` shall add the text as a new message to the polite region (`politeness: 'polite'`, the default), which a screen reader reads once it finishes what it is reading, or to the assertive region (`'assertive'`), which interrupts it. Every announcement is kept, also several made in one tick (a row removed and a result count in the same event), so each is read; the other region keeps its messages. Each message leaves its region seven seconds after it was added, as React Aria's announcer does, so a reader browsing the page later meets no stale message. Unmounting clears the pending removals, and so does any clean-up of the announcer's effects while it stays mounted (StrictMode's check, a hidden `Activity`), which also empties both regions, so no message outlives its delay. `announce` is stable for the announcer's lifetime and is called from event handlers and effects, not during render.

Implementation: `src/components/announcer/announcer.tsx`
Verification: `src/components/announcer/announcer.test.tsx`, `e2e/announcer.spec.ts`

### UIC-ANNOUNCER-1.3 - Repeated text

Announcing the text a region already holds shall add it again as its own message, so the same words are read again (an item moved twice in a row).

Implementation: `src/components/announcer/announcer.tsx`
Verification: `src/components/announcer/announcer.test.tsx`

### UIC-ANNOUNCER-1.4 - Scope

`useAnnounce()` shall return the `announce` of the nearest enclosing `Announcer`, so an inner announcer serves its own subtree. Outside any announcer it returns a function that does nothing, so a component can announce without requiring one.

Implementation: `src/components/announcer/announcer.tsx`
Verification: `src/components/announcer/announcer.test.tsx`

### UIC-ANNOUNCER-1.5 - Drawn alone for new children

An `Announcer` drawn again with new `children` and the same messages and props shall not draw its live regions again, so a host may hand its page down through it as `children` without drawing the regions for every change of the page.

Implementation: `src/components/announcer/announcer.tsx`
Verification: `src/components/announcer/announcer.test.tsx`

## Hooks

| Hook                      | Kind      | Values | Description                                                                             |
| ------------------------- | --------- | ------ | --------------------------------------------------------------------------------------- |
| `ui-announcer`            | root      |        | The hidden element holding the regions (also `ui-visually-hidden`).                     |
| `ui-announcer__polite`    | slot      |        | The polite live region (`role="status"`).                                               |
| `ui-announcer__assertive` | slot      |        | The assertive live region (`role="alert"`).                                             |
| `ui-announcer__message`   | slot      |        | One announcement in a region, atomic.                                                   |
| `data-live-announcer`     | attribute | `true` | Set by a component whose announcer stays readable while a modal overlay hides the page. |
