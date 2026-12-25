# Portal

`Portal` renders its children outside the surrounding layout, in an overlay container, while keeping them in the React tree. The container is the document body unless `PortalContainerProvider` or `PortalHost` chooses another. Every portal sits on one of a fixed, ordered set of overlay layers, so a later layer always stacks above an earlier one. A portal draws nothing of its own: the overlay inside it draws its surface, places itself and owns its semantics.

React Aria overlays (`Popover`, `Modal`, `Tooltip`, `UNSTABLE_Toast*`) portal themselves and are positioned and dismissed by React Aria. They do not go inside a `Portal`, but they render into the same container: `PortalContainerProvider` and `PortalHost` set React Aria's portal provider too (UIC-PORTAL-1.2). `Portal` is for overlays the library or a host builds without a React Aria overlay, and it cooperates with open React Aria overlays as described in [UIC-PORTAL-3.2](#uic-portal-32---react-aria-overlays).

## UIC-PORTAL-1 - Container

### UIC-PORTAL-1.1 - Rendering into the container

`Portal` shall render its children inside a wrapper element carrying `ui-portal`, appended as a child of the overlay container, which is the document body when no provider chooses one. The children stay in the React tree of the component that renders the portal: they read its context, and their React events bubble to its React ancestors, not to the ancestors of the container.

Implementation: `src/components/portal/portal.tsx`
Verification: `src/components/portal/portal.test.tsx`, `e2e/portal.spec.ts`

### UIC-PORTAL-1.2 - Choosing the container

`PortalContainerProvider` shall make its `container` element the container of every portal below it; the nearest provider wins, and a provider without `container` keeps the outer one. A `container` of `null` means the container is not available yet: portals below render nothing until it is, and never fall back to the document body. The provider shall also point React Aria's portal provider at the same container, so every library overlay below renders there, whether it is a `Portal` or a React Aria overlay: popovers, menus, selects, dialogs, drawers, the command palette, tooltips and toasts. Overlays the library portals itself render through `Portal` (floating and retained dialogs, `TourSpotlight`) or, when they position themselves against their containing block, straight into the same container with the same wait for hydration and for a container that is not ready (`AnchoredTooltip`). The provider keeps one empty, `hidden` element marked `data-react-aria-top-layer` in the container it is given, so that a combobox, which hides the page around its input and its list before the list is there, never hides the container itself and with it the list's options.

Implementation: `src/components/portal/portal.tsx`
Verification: `src/components/portal/portal.test.tsx`, `e2e/portal.spec.ts`

### UIC-PORTAL-1.3 - Portal host

`PortalHost` shall render its children followed by one container element carrying `ui-portal-host`, and make that element the container of every portal below it, so overlays stay in the host's part of the page (a themed preview, an embedded frame) and inherit what the stylesheet sets there. This holds for every library overlay (UIC-PORTAL-1.2), and the options of a combobox opened in the host are exposed to assistive technology as they are in the document body. Removing the `PortalHost` removes its container and every portal in it. A `PortalHost` nested inside another is the container for the portals below it.

Implementation: `src/components/portal/portal.tsx`, `labs/reference/portal.css`
Verification: `src/components/portal/portal.test.tsx`, `e2e/portal.spec.ts`

### UIC-PORTAL-1.4 - Server rendering and hydration

`Portal` shall render nothing on the server and during hydration, and mount its content in the container right after hydration, so server and client markup match.

Implementation: `src/components/portal/portal.tsx`
Verification: `src/components/portal/portal.test.tsx`

### UIC-PORTAL-1.5 - Rendering in place

`inPlace` shall render the portal's wrapper where the portal is declared instead of in the container, with the same hooks, layer, z-index and top-layer mark, so an overlay can stay inline for tests or an embedded host while it keeps its layer. A portal in place also renders on the server, since it needs no container.

Implementation: `src/components/portal/portal.tsx`
Verification: `src/components/portal/portal.test.tsx`, `e2e/portal.spec.ts`

### UIC-PORTAL-1.6 - Nodes of another window

Components rendered into another window's document, a same-origin frame or a popup window a `PortalHost` sits in, shall treat that window's nodes as their own: event targets, focused elements and focus targets are recognised as nodes, elements, HTML elements and shadow roots by their node type and namespace, and events by their fields, never by the script window's constructors, so fields in the frame keep their keys, forms focus their first invalid control and cell editing, drags and focus rescue follow the target. Lint rejects `instanceof Node`, `Element`, `ShadowRoot`, an HTML or SVG element constructor or an event constructor in the library's source. When a menu, select, dialog or popover opened there closes, focus returns to the control it was opened from in that document, as it does in the page ([UIC-PRIMITIVES-3.7](PRIMITIVES.md#uic-primitives-37---focus-after-an-opener-that-is-gone)).

Implementation: `src/utils/is-element.ts`, `src/utils/focus-target.ts`, `eslint.config.js`, `src/utils/opener-recovery.ts`
Verification: `src/utils/is-element.test.ts`, `src/utils/opener-recovery.test.tsx`, `e2e/portal.spec.ts`

### UIC-PORTAL-1.7 - Own document and window

Components shall listen, look up and measure in the document and window of their own element (`getOwnerDocument`, `getOwnerWindow`), so in a same-origin frame or a popup window they hear that window's keys and presses, find ids in their own tree (its shadow root, else its document) and, for ids of their own parts or targets, only inside themselves, hit-test, read the focused element and computed styles, schedule animation frames and read the pixel ratio there. A dialog or popover there is named by its title, a section of a list, tree or character grid by its heading, and the hidden descriptions of drag handles, sortable columns, tags and date fields are in that tree too. A press on a slider's track, a color area or a color wheel ends, and reports its end, when the pointer is released there. Keyboard focus is told from pointer focus (`data-focus-visible`) by the keys and presses of the window a `PortalContainerProvider`'s container is in, as it is in the page. An open modal dialog, drawer, select list or popover makes the rest of its own window's page inert and stops that page from scrolling, as it does in the page; the frame it is in stays visible to assistive technology. An overlay with no element yet reads the document of its portal container. Lint rejects the script's `document`, `window`, `getComputedStyle`, `requestAnimationFrame` and `cancelAnimationFrame` in `src/components`, except where a choice is made in render before there is an element (eye-dropper and touch-pointer support, the default portal container and the pane host a dock panel creates), where the controller owns no element, and for leaving or opening a page. Timers use the bare `setTimeout` and `clearTimeout`.

Implementation: `src/utils/owner-window.ts`, `src/primitives/focus.ts`, `src/primitives/window-block.ts`, `src/primitives/own-names.ts`, `src/utils/own-descriptions.ts`, `src/utils/forward-release.ts`, `src/components/portal/portal.tsx`, `eslint.config.js`
Verification: `src/utils/owner-window.test.ts`, `src/components/problem-list/problem-list.test.tsx`, `src/components/pdf-viewer/page-bitmap.test.ts`, `e2e/portal-window.spec.ts`

### UIC-PORTAL-1.8 - Shadow roots

`enableShadowRoots()` shall turn on support for rendering inside shadow roots, as web components hold the library, for the whole page: presses, focus moves, focus containment and outside-press checks follow events and focus across shadow boundaries, through React Aria's shadow DOM support. A host calls it once before rendering into a shadow root; it cannot be turned off, and without it presses on the library's buttons inside a shadow root may not register. Ids a component looks up inside itself are found in its own tree and never outside the component (UIC-PORTAL-1.7). Overlays may open in the page while their controls sit in the shadow root: a menu opened by a mouse press stays open when that press then focuses its button. The caret of a code editor and the text a reader selects are read in that shadow root, so brackets are marked, a PDF selection is reported and the end of a selection opens no card.

Implementation: `src/components/portal/shadow-roots.ts`, `src/primitives/flags.ts`, `src/primitives/overlays.ts`, `src/utils/text-selection.ts`
Verification: `src/utils/text-selection.test.ts`, `e2e/portal-window.spec.ts`, `e2e/merge-view.spec.ts`, `e2e/text-diff.spec.ts`, `e2e/redline-compare.spec.ts`, `e2e/annotation-layer.spec.ts`, `e2e/portal.spec.ts`

## UIC-PORTAL-2 - Layers

### UIC-PORTAL-2.1 - Layer order

The library shall define seven overlay layers, lowest to highest: `backdrop`, `drawer`, `modal`, `dropdown`, `context-menu`, `tooltip` and `toast`, exported in that order as `overlayLayers`; `isLayerAbove(layer, other)` reports whether one layer stacks above another. `Portal` shall publish its `layer` in `data-layer`; the default is `dropdown`.

Implementation: `src/components/portal/layers.ts`, `src/components/portal/portal.tsx`
Verification: `src/components/portal/portal.test.tsx`, `e2e/portal.spec.ts`

### UIC-PORTAL-2.2 - Stacking

The portal wrapper shall be positioned absolutely at the top left of its containing block and carry the z-index of its layer as a functional inline style, so content on a later layer stacks above content on an earlier one whatever order they mount in, and portals on one layer stack in mount order. The default z-indexes are 100, 110, 120, 130, 140, 150 and 160 in layer order. `layerZIndex` on `PortalContainerProvider` or `PortalHost` replaces the z-index of the layers it lists, merged over the outer provider's, and `useLayerZIndex(layer)` returns the value in effect, for components that position their own layer (for example to pass to a React Aria `Popover`, whose own inline z-index is 100000).

Implementation: `src/components/portal/portal.tsx`, `src/components/portal/layers.ts`
Verification: `src/components/portal/portal.test.tsx`, `e2e/portal.spec.ts`

## UIC-PORTAL-3 - Accessibility and React Aria

### UIC-PORTAL-3.1 - No semantics of its own

The portal wrapper and the portal host shall add no role, accessible name, tab stop or focus management. The overlay inside owns them; because the container follows the page in document order, an overlay that belongs to a trigger references it by id (`aria-controls`, `aria-describedby`) and manages its own focus.

Implementation: `src/components/portal/portal.tsx`
Verification: `src/components/portal/portal.test.tsx`, `e2e/portal.spec.ts`

### UIC-PORTAL-3.2 - React Aria overlays

A portal on a layer above `modal` (`dropdown`, `context-menu`, `tooltip`, `toast`) shall be marked as a top layer for React Aria (`data-react-aria-top-layer`), so that while a React Aria modal is open its content is not hidden from assistive technology or made inert, focus can move into it from the modal, and using it does not dismiss React Aria overlays. `topLayer` turns the mark on or off for any layer. A portal opened while a modal is open stays reachable as long as its container is not inside content the modal has hidden; the document body never is.

Implementation: `src/components/portal/portal.tsx`
Verification: `src/components/portal/portal.test.tsx`, `e2e/portal.spec.ts`

### UIC-PORTAL-3.3 - Hooks and caller attributes

`Portal` and `PortalHost` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes and `id` to their element.

Implementation: `src/components/portal/portal.tsx`
Verification: `src/components/portal/portal.test.tsx`

## Hooks

| Hook             | Kind      | Values                                                                        | Description                                                           |
| ---------------- | --------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `ui-portal`      | root      |                                                                               | The wrapper a portal renders in its container.                        |
| `ui-portal-host` | root      |                                                                               | The container element a `PortalHost` renders after its children.      |
| `data-layer`     | attribute | `backdrop`, `drawer`, `modal`, `dropdown`, `context-menu`, `tooltip`, `toast` | The portal's overlay layer; its z-index is set inline from the layer. |
