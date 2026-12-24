# Composition

How a caller composes its own elements with library components: swapping the element a component renders, merging props onto a part the caller builds, and filling a component's named parts through slot props. The element and prop composition helpers live in `src/utils/` and are exported from the package root; collection identity adapters stay internal. Every library component that offers one of these follows the contract here, so a host learns it once.

## UIC-COMPOSITION-1 - Element swapping

### UIC-COMPOSITION-1.1 - Components on building blocks

A library component built on a building block from `src/primitives/` that lets the caller swap its element shall declare `render` itself, typed `ElementRender<E, State>` with a state interface the library declares, and hand it to the building block. The building block calls it with the element's props, which already carry the library's hook classes and data attributes beside the states, handlers and ref, and with the component's state.

Implementation: `src/utils/render-element.ts`
Verification: `src/utils/render-element.test.tsx`

### UIC-COMPOSITION-1.2 - Library-owned elements

A library-owned element that the caller may swap shall take `render(props, state)`, typed `ElementRender<E, State>`, and render through `renderElement(type, props, { render, state })`: without `render` it renders `type` with `props`; with it, the caller returns one element of the same type with `props` and their `ref` spread on it, merging its own with `mergeProps`. `state` holds the states the component publishes. [Overflow List](OVERFLOW-LIST.md) applies it to its root.

Implementation: `src/utils/render-element.ts`, `src/components/overflow-list/overflow-list.tsx`
Verification: `src/utils/render-element.test.tsx`, `src/components/overflow-list/overflow-list.test.tsx`, `e2e/overflow-list.spec.ts`

### UIC-COMPOSITION-1.3 - Native tag

A component that lets the caller choose its native tag shall take it as `as`, typed with the tags it allows and defaulting to its semantic tag, as the layout primitives (`Stack`, `Cluster`, `Grid`, `GridItem`), `Separator` and `VisuallyHidden` do; no component spells it `elementType`. Native attributes and the ref belong to the chosen element. `render` stays for composing the caller's own element and reading render state: where a component takes both, `render` receives the finished props of the element `as` chose and its element replaces it.

Implementation: `src/components/layout/layout.tsx`, `src/components/separator/separator.tsx`, `src/components/visually-hidden/visually-hidden.tsx`
Verification: `test/public-types.test.ts`

## UIC-COMPOSITION-2 - Merging props

### UIC-COMPOSITION-2.1 - Props

`mergeProps(...props)` shall merge props objects left to right: handlers named `on` followed by a capital letter run in order and the last one's return value is kept, `className`s are joined with a space, `style` objects are merged property by property, refs are combined, and every other prop comes from the last object that sets it to something other than `undefined`.

For a tuple of input objects, `MergedProps` shall follow this order. A possibly undefined override keeps the earlier value as a possibility. Two defined refs yield a callback, two class strings yield a string, and two style objects keep the later value for each shared key. A chained handler returns the last handler's result.

Implementation: `src/utils/merge-props.ts`
Verification: `src/utils/merge-props.test.ts`

### UIC-COMPOSITION-2.2 - Refs

`mergeRefs(...refs)` shall return one callback ref that hands the element to every ref object and callback given, skips `null` and `undefined` ones, and on detach clears the objects, calls the callbacks with `null`, or runs the cleanup a React 19 callback ref returned instead. Components that keep their own ref beside the caller's `ref` merge them the same way, so a caller's callback ref cleanup runs once for each attachment when the element detaches, including the extra attachment of Strict Mode; none keeps its own ref-merging code.

Implementation: `src/utils/merge-props.ts`, `src/utils/use-forwarded-ref.ts`, `src/components/code-editor/use-code-surface.ts`, `src/components/context-menu/context-menu-target.ts`
Verification: `src/utils/merge-props.test.ts`, `src/utils/use-forwarded-ref.test.tsx`, `src/components/code-editor/code-editor.test.tsx`, `src/components/context-menu/context-menu-target.test.tsx`

### UIC-COMPOSITION-2.3 - ID reference lists

`joinIds(...ids)` shall join element ids into an ARIA reference list (`aria-describedby`, `aria-labelledby`, `aria-controls`), leaving out absent ids (`undefined`, `null`, `false`, `""`), and return `undefined` when none is left, so the attribute is not rendered. Components join ids through it rather than their own copies.

Implementation: `src/utils/join-ids.ts`
Verification: `src/utils/join-ids.test.ts`

### UIC-COMPOSITION-2.4 - Native props of containers

A component shall declare the native props it takes. Most list them one by one (`Pick<NativeProps<E>, …>`). A container whose spec says it forwards its element's native props (the layout primitives, `ScrollRegion`, `SplitView`, `FocusScope`, `OverflowList`, `TruncationTooltip` and `List`) takes them through `ContainerProps<E>`: every attribute, ARIA attribute and handler of the element except `dangerouslySetInnerHTML`, which would replace the content the component renders. No props interface reaches for React's `HTMLAttributes` types.

Implementation: `src/core/props.ts`
Verification: `test/public-types.test.ts`

### UIC-COMPOSITION-2.5 - Root refs

A component that renders a root element of its own shall declare its `ref` through `RefProps<E>`, typed with that root's element, and forward it to that root, merging it with any ref of its own (UIC-COMPOSITION-2.2). A ref that reaches another element is declared on its own beside it, such as the `inputRef` of [Checkbox](CHECKBOX.md) and [Switch](SWITCH.md), whose `ref` is their `<label>` root. Providers, triggers and other components that render no element of their own take no `ref`; they are listed, each with the reason, in `scripts/lib/root-refs.mjs`. `npm run check:public-types` fails when an exported component outside that list declares no `ref`, or when a listed one takes a `ref` or is no longer exported, so a new component cannot leave the contract unnoticed.

Implementation: `src/core/props.ts`, `scripts/lib/root-refs.mjs`
Verification: `test/public-types.test.ts`, `test/root-refs.test.tsx`, `test/script-lib.test.ts`

### UIC-COMPOSITION-2.6 - Shared vocabulary in props

Props shall name the shared vocabulary of `src/core/props.ts` directly: `ControlSize` for control heights (`Button`, `SegmentedChoice`, `Breadcrumb`, `Combobox` and the components that pass a size on to them), `Tone` for tones (`Badge`, `Banner`, `Dialog`, `StatusLight`, `Tag`), and `Density` or a subset of it for spacing. No module exports a type that only renames a core type. Joining controls into one run is the boolean `attached` beside `density`, on [Button Group](BUTTON.md) and on a toolbar row's groups ([UIC-TOOLBAR-ROW-1.6](TOOLBAR-ROW.md#uic-toolbar-row-16---attached-toolbar-groups)), never a density value. A subset with its own meaning, such as an avatar's geometry, keeps its own name.

Implementation: `src/core/props.ts`, `src/components/button/button-group.tsx`, `src/components/toolbar-row/toolbar-row.tsx`
Verification: `test/public-types.test.ts`

## UIC-COMPOSITION-3 - Slots

### UIC-COMPOSITION-3.1 - Slot props

A component that lets the caller replace one of its named parts with its own content shall export a library part for each such slot (for example `CardTitle`), which takes the props the slot needs (its `id`, its hook class and a `ref` that tells the component the part rendered) from the component through a React context the library owns, and renders the part's element with them, merging the caller's `className` and `data-*` attributes. Outside its component a part renders its element without those props. Callers never assemble slot contexts, `slot` props or a building block's providers. [Card](CARD.md#uic-card-14---slotted-title-in-a-custom-header) applies it to the title and the action of a custom header (`CardTitle`, `CardAction`).

Implementation: `src/components/card/card-parts.tsx`, `src/components/card/card.tsx`
Verification: `src/components/card/card.test.tsx`, `e2e/card.spec.ts`

## UIC-COMPOSITION-4 - Collection identity

### UIC-COMPOSITION-4.1 - Library-owned keyed siblings

Where a library component renders repeated elements itself, the React keys shall preserve the type of a caller's `Key`: numeric `1` and text `"1"` identify different elements, whose local state stays with them when reordered or removed. Public IDs and callback values retain the caller's original type. Internal compound identities shall encode their parts without delimiter collisions. A section and a table column take collection keys of their own kind, so either may share an id with an item of its collection. Self-iterating key iterators retain their values across renders; reusable arrays and Sets continue to reflect caller mutations, including through a memoized collection component, which compares their contents with those of its last render. A string passed as an iterable of selection keys contributes its Unicode code points, apart from the reserved `all` selection.

Implementation: `src/utils/to-key-identity.ts`, `src/utils/to-collection-key.ts`, `src/utils/from-collection-key.ts`, `src/utils/collection-selection.ts`, `src/utils/materialize-iterator.ts`, `src/utils/key-collection-children.tsx`, `src/utils/create-key-index.ts`, `src/utils/memoize-collection.tsx`
Verification: `src/utils/to-key-identity.test.ts`, `src/utils/to-collection-key.test.ts`, `src/utils/from-collection-key.test.ts`, `src/utils/collection-selection.test.ts`, `src/utils/materialize-iterator.test.ts`, `src/utils/create-key-index.test.ts`, `src/components/menu/menu.test.tsx`, `src/components/list-row/list-view.test.tsx`, `src/utils/memoize-collection.test.tsx`

### UIC-COMPOSITION-4.2 - Collection items behind a host component

A library collection item (`TabsTrigger`, `TabsContent`, `Tag`, `ListViewItem`, `ListViewSection`, `MenuItem`, `MenuSection`) shall encode its own `id` into the collection key it hands its building block, so that an item rendered through a host component that forwards its props (React Aria's reuse pattern), written as a child or returned for each of `items` (where the item's `key` or `id` stands in for a missing `id`), is addressed by its `id` like a direct child: selection, default selection, disabled keys, tab panels and every callback (`onAction`, `onSelectionChange`, `onRemove`, renames and moves) use the caller's `id` with its type. A host component that does not pass `id` on to the item leaves it without one. The collection key is opaque: React Aria writes it as the item's `data-key`, which is not the caller's `id` and is not for styling.

Implementation: `src/utils/to-collection-key.ts`, `src/utils/key-collection-children.tsx`, `src/components/tabs/tab.tsx`, `src/components/tabs/tabs.tsx`, `src/components/tag-group/tag-group.tsx`, `src/components/list-row/list-view.tsx`, `src/components/menu/menu-item.tsx`
Verification: `src/utils/to-collection-key.test.ts`, `src/components/tabs/tab-keys.test.tsx`, `src/components/tag-group/tag-group.test.tsx`, `src/components/list-row/list-view.test.tsx`, `src/components/menu/menu.test.tsx`

## UIC-COMPOSITION-5 - Controlled state

### UIC-COMPOSITION-5.1 - Controllable values

A value a component lets the caller control (`value`/`defaultValue` with `onChange`, or `<thing>`/`default<Thing>` with `on<Thing>Change`) shall follow the caller's value while it is defined and otherwise keep the component's own copy, starting at the default. Setting it updates the own copy only when uncontrolled, and calls the change handler only when the new value differs from the current one (`Object.is`), as React Aria's controlled state does, so setting the current value again reports nothing. Two uncontrolled sets in one event compare the second with the first; a set while controlled compares with the controlled value, whatever the own copy did before the caller took control. A caller that stops controlling the value (it turns `undefined`) leaves the own copy at the last controlled value, not at the default it had on the first render, so the shown value stays where it was, as React Aria's controlled state keeps it; a `default…` given at that moment is ignored, and a development build warns once. A controlled `null` counts as a value. Releasing it leaves the control empty without calling the change handler.

Implementation: `src/core/controllable-state.ts`, `src/utils/use-held-selection.ts`, `src/utils/use-persisted-value.ts`
Verification: `src/core/controllable-state.test.ts`, `test/controlled-release.test.tsx`

## UIC-COMPOSITION-6 - Host recipe labs

### UIC-COMPOSITION-6.1 - Copyable collection layouts

The discoverable `composition-collections` lab shall show twelve independent host recipes: grouped activity, before/after values, dismissible updates, revision selection, display choices, saved views, column assignments, permission choices, related constraints, source selection, query submission and collection management. Each starts in its documented state, including duplicate mapping validation and inherited access. Shared reference styles and library layout props supply spacing, alignment and wrapping; recipe-specific stylesheets, inline visual styles and custom layout classes are unnecessary. At compact and wide viewport widths the recipes shall avoid overlapping controls and page overflow; a component may retain its own contained scroller.

Implementation: `labs/composition-collections.html`, `labs/src/composition-collections.lab.tsx`, `labs/src/composition-collections-feeds.tsx`, `labs/src/composition-collections-options.tsx`, `labs/src/composition-collections-views.tsx`, `labs/src/composition-collections-editors.tsx`, `docs/HOST-COMPOSITIONS.md`
Verification: `e2e/composition-collections.spec.ts`

### UIC-COMPOSITION-6.2 - Host collection interactions

The collection recipes shall keep host state with ordinary library callbacks: dismissing updates reaches an empty collection, bulk permission changes preserve read-only inherited grants, and asynchronous rename failure retains the proposed name and its error until corrected. Rejected asynchronous creation keeps its dialog, proposed name and error until corrected; accepted creation restores focus to its trigger. Creation and selection remain operable through accessible controls. Query submission uses CodeEditor onSubmit for its command key, without repeating completion or input-method keyboard handling. The examples introduce no public domain workflow component.

Implementation: `labs/src/composition-collections-feeds.tsx`, `labs/src/composition-collections-options.tsx`, `labs/src/composition-collections-editors.tsx`
Verification: `e2e/composition-collections.spec.ts`

### UIC-COMPOSITION-6.3 - Copyable editor layouts

The discoverable `composition-editors` lab shall show seven independent host recipes: event drafts, timeline drafts, asset placement, typed rows, raw source editing, selected-row actions and state visualizations. Each uses library controls with the shared reference stylesheet and layout props, without recipe-specific visual styles. At compact and wide widths controls shall remain usable without overlap or page overflow, while contained component scrollers remain available.

Implementation: `labs/composition-editors.html`, `labs/src/composition-editors.lab.tsx`, `labs/src/composition-editors.tsx`, `labs/src/composition-editors-grid.tsx`, `docs/HOST-COMPOSITIONS.md`
Verification: `e2e/composition-editors.spec.ts`

### UIC-COMPOSITION-6.4 - Host editor interactions

The editor recipes shall demonstrate host-owned draft validation and commit, selected-row bulk actions with explicitly scoped CSV preview, source apply/cancel, asynchronous asset selection followed by proportional dimensions and placement, and ordered typed rows whose select chooses the row's numeric field and its limits, added and removed by the host within row count bounds, with focus moved after each edit and every field disabled through a fieldset. Generic CalendarView, Timeline, AssetPicker, Table, CodeEditor, Fieldset and field interactions remain with the library. Copying a recipe shall not require a public wrapper that combines these host policies.

Implementation: `labs/src/composition-editors.tsx`, `labs/src/composition-editors-grid.tsx`
Verification: `e2e/composition-editors.spec.ts`

## UIC-COMPOSITION-7 - Number props

### UIC-COMPOSITION-7.1 - Sizes and counts

A size in pixels a component lays out with or divides by (a row height, a column width, a slider step) shall be read through `readSizeProp`: a value that is not finite or not above 0, as a setting read from storage or a size measured before layout may be, reads as the component's default size. A count of things a component draws (cells of a code, visible months, rows and columns of a picker) shall be read through `readCountProp`: rounded down to a whole number and kept in the component's range, its default when it is not a number. A bound that is not a finite number reads as its default. A state that resets to a number prop compares with `Object.is`, so a not-a-number value does not reset it on every render. None of these throws, loops or freezes the page; a development build warns about each value it corrected.

Implementation: `src/utils/number-props.ts`
Verification: `src/utils/number-props.test.ts`, `src/utils/number-props-components.test.tsx`
