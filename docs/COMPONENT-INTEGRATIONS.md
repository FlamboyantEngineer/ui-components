# Component integration examples

These examples use the package root for component families, `/chat` for the full Chat and `/utils` for the canvas hook. Each snippet shows the relevant part of a host component. Names such as `chatProps` stand for the host's existing data and callbacks.

## Keep the same image in view

Previously a host held a second URL, recorded scroll offsets and watched the stage until the image loaded. Pass the updated URL with the same item ID instead.

```tsx
<MediaViewer
  isOpen={open}
  onOpenChange={setOpen}
  items={[{ id: photo.id, name: photo.name, src: photo.url }]}
/>
```

A new URL or data URL keeps the existing zoom, rotation and pan. If dimensions change, the viewer keeps the same fractional point at the centre where the new image permits. A failure exposes Retry. The same rule applies if `onImageError` supplies another URL. A different image gets a different ID and starts a fresh view. Try [Refreshing an image](../labs/media-viewer.html).

## Open a pane and add rail actions

A synthetic click on the panel toggle could close the very pane the caller meant to show. The footer also needed a sibling grid row. Use the panel's handle and footer slot together.

```tsx
const panel = useRef<DockPanelHandle>(null);

return (
  <>
    <Button onPress={() => panel.current?.openPane('details')}>Show details</Button>
    <DockPanel
      label="Tools"
      handleRef={panel}
      overlayBelow={600}
      railFooter={<Button onPress={showSettings}>Settings</Button>}
    >
      <DockPanelPane id="details" label="Details" icon={FolderGlyph}>
        {details}
      </DockPanelPane>
    </DockPanel>
  </>
);
```

Use `selectPane(key)` to change the selected pane without opening a closed panel. Use `open()`, `close()` or `toggle()` to act on the current selection. The handle honors forced collapse and disabled panes. In drawer mode the saved expansion preference stays intact. For controlled props, apply the requested selection and expansion in their change callbacks. [Try both modes](../labs/dock-panel.html).

## Suspend transcript interactions

Previously the host mounted a portal in the log, changed `inert`, hid the jump buttons and repeated the setup after each conversation change. Both [Chat](../labs/chat.html) and [ChatTranscript](../labs/chat-transcript.html) accept the same two props.

```tsx
<Chat
  {...chatProps}
  isTranscriptInert={waiting}
  transcriptOverlay={
    waiting && (
      <div>
        <p role="status">Waiting for a result</p>
        <Button onPress={stop}>Stop</Button>
      </div>
    )
  }
/>
```

The overlay sits outside the inert log. The header and composer remain available. Supply an accessible name for interactive controls and localize the status. Omit `isTranscriptInert` when the log should remain interactive.

## Persist a queue action

Replace `onQueueChange={next => persist(diff(queue, next))}` and any edit-ID bookkeeping with the operation passed to the callback.

```tsx
<Chat
  {...chatProps}
  queue={queue}
  onQueueChange={async (next, operation) => {
    await persist(operation);
    setQueue(next);
  }}
  onSendError={showError}
  onSteer={steer}
  onSendNow={sendNow}
/>
```

The `ChatQueueOperation` union carries the final text, tokens and attachments for an `edit`, even when only the files changed. A `remove` carries the ID and a `reorder` carries the ordered IDs. The example assumes serialized saves for one conversation. For concurrent writes, reconcile the server's response by conversation and revision in the host. Return the promise so the UI observes acceptance and rejection. Existing one-argument handlers remain valid. Steer takes a queued ID and Send now takes the outgoing message. [See the queue lab](../labs/chat.html).

## Act on the right row

Replace a wrapper's `event.target.closest('[role="row"]')`, label markers and keyboard menu listeners with row callbacks. In replace-selection mode one click selects, and Enter or a double-click activates.

```tsx
<Tree
  aria-label="Shelves"
  items={shelves}
  getTextValue={(shelf) => shelf.name}
  selectionMode="single"
  selectionBehavior="replace"
  onItemActivate={(item, row) => showDetails(item, row)}
  itemMenu={(item) => [{ id: 'info', label: `About ${item.name}` }]}
  onItemMenuAction={(key, item, row) => runAction(key, item, row)}
/>
```

Use `onItemDoubleClick={inspectClick}` for a distinct pointer action. The handler receives the item and the event. Call `event.preventDefault()` there to suppress activation for that double-click. The row is a live anchor while mounted. Use the stable item ID for longer-lived state in a virtualized tree. [Try the Tree](../labs/tree.html).

## Revalidate a branch

Instead of tracking expanded IDs and a map of pending requests, let the Tree schedule requests. Keep the data and the decision to request an explicit refresh in the host.

```tsx
const tree = useRef<TreeHandle>(null);

return (
  <>
    <Button onPress={() => tree.current?.reloadExpanded()}>Refresh open shelves</Button>
    <Tree
      aria-label="Shelves"
      handleRef={tree}
      items={shelves}
      getTextValue={(item) => item.name}
      hasChildItems={(item) => item.isShelf}
      refreshOnExpand
      onLoadChildren={async (item, { signal }) => {
        const children = await readChildren(item.id, signal);
        if (!signal.aborted) replaceChildren(item.id, children);
      }}
    />
  </>
);
```

Keep `hasChildItems` true for refreshable empty branches. Use `tree.current?.reloadChildren(id)` for one branch. The load context's `reason` distinguishes `initial`, `expand`, `reload` and `retry`. Return the request promise for retry feedback and check the signal before publishing controlled data. [See the Tree lab](../labs/tree.html).

## Return focus from a popover

Drop the Escape listener, unmount ref, deferred focus call and trigger measurement. A controlled non-modal popover inside a panel's local portal can use the regular trigger.

```tsx
<PopoverTrigger isOpen={open} onOpenChange={setOpen}>
  <Button>Options</Button>
  <Popover isNonModal matchTriggerWidth title="Options">
    {options}
  </Popover>
</PopoverTrigger>
```

Escape returns to the available trigger. An outside press can move focus elsewhere. A separate opener can also supply `triggerRef` directly on the popover. [Try the controlled picker](../labs/popover.html).

## Offer Copy without an observer

Replace `onCopy={() => {}}` with `<Chat {...chatProps} allowsCopy />`. Supply `onCopy={recordCopy}` only when the host needs notification. Existing callbacks still enable Copy by default. [See message actions](../labs/chat.html).

## Fill a bounded tab area and close tabs together

Replace the panel sizing and padding overrides with `layout="fill"`. Instead of reconstructing the list of removable tabs in a custom menu, apply the keys from a single request.

```tsx
<Tabs layout="fill">
  <TabsList
    aria-label="Pages"
    onRemoveTabs={({ keys }) => setPages((open) => open.filter((p) => !keys.includes(p.id)))}
  >
    {pages.map((p) => (
      <TabsTrigger key={p.id} id={p.id} isPinned={p.pinned} isRemovable={p.canClose}>
        {p.title}
      </TabsTrigger>
    ))}
  </TabsList>
  {pages.map((p) => (
    <TabsContent key={p.id} id={p.id}>
      {p.view}
    </TabsContent>
  ))}
</Tabs>
```

The parent supplies a bounded size. The callback receives `type` (`close`, `close-others` or `close-all`), the source `key` and eligible `keys` in order. Disabled, pinned and protected tabs survive. For controlled selection, apply the selection change as well. [Try the tab menu](../labs/tabs.html).

## Size a split against its container

Replace `window.matchMedia` and per-axis storage code with a function of the parent's content box.

```tsx
<SplitView
  getOrientation={({ width }) => (width < 560 ? 'vertical' : 'horizontal')}
  panes={[{ id: 'list', minSize: 20, maxSize: 60 }, { id: 'details' }]}
  defaultSizes={[35, 65]}
  persistKey="reading"
>
  {[list, details]}
</SplitView>
```

Size the parent independently of its children. The resizable split uses `reading:horizontal` and `reading:vertical` through provider storage. Controlled `sizes` take precedence. For a track without a resize handle, replace hand-written grid columns with `<SplitView fixedPane={{ pane: 'second', size: 120 }}>{list}{details}</SplitView>`. Existing `ratio` layouts work unchanged. [Try changing the container width](../labs/split-view.html).

## Draw with the shared canvas viewport

A drawing surface previously needed its own resize observer, wheel listener, pointer capture and coordinate transforms. Keep the drawing and hit testing in the host, and let `useCanvasViewport` manage the view.

```tsx
const { viewport, viewportProps, toContentPoint } = useCanvasViewport({
  bounds: drawing.bounds,
  panButton: 1,
  zoomsOnWheel: true,
});

return (
  <div {...viewportProps} aria-label="Drawing" className="drawing">
    <svg width="100%" height="100%" onClick={(e) => inspect(toContentPoint(e.clientX, e.clientY))}>
      <g transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom / 100})`}>
        {drawing.content}
      </g>
    </svg>
  </div>
);
```

Give `.drawing` a height and `overflow: clip`. The hook supplies the touch interaction style. Keep it when merging styles. Use the primary mouse button by default or `panButton: 1` for the middle button. A touchpad pinch zooms at the pointer. Use `stepZoom(1)` or `stepZoom(-1)` to zoom by one level. Use `zoomTo(100)` for actual size. Without `zoomsOnWheel`, the ordinary wheel pans. Arrows pan the focused container, + and - zoom, 0 resets zoom and Home fits.

Use `viewport` and `onViewportChange` to control the transform, `defaultViewport` to start with a saved view or `setViewport(saved)` to restore one later. With neither initial value, the first measured bounds fit automatically. The hook keeps the view as content changes and updates `size` on resize. Call `fit()` to fit the new bounds. Like DiagramCanvas, zoom commands range from 25% to 400%, with fitting limited to 100%. Coordinates use layout pixels from the inside of the container border. The conversion supports axis-aligned ancestor scaling. Try the [interactive drawing](../labs/src/diagram-canvas-viewport.tsx) in the [Diagram Canvas lab](../labs/diagram-canvas.html).
