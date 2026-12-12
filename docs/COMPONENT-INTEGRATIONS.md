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
