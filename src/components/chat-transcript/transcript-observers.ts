'use client';

import { type RefObject, useEffect, useLayoutEffect } from 'react';
import { noteMessageChange } from './transcript-commit.js';
import type { TranscriptRuntime, TranscriptSettings } from './transcript-runtime.js';
import { syncWithScroll } from './transcript-sync.js';

/** Measures the mounted children of a virtualized transcript, while a host does not hide it. */
export function measureWindow(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const viewport = runtime.viewport.current;
  const feed = runtime.feed.current;
  if (settings.virtualized && viewport && feed && !runtime.keeper.isConcealed()) {
    runtime.windowModel.measure(viewport, feed, runtime.mountedItems);
  }
}

/** Observers: controls inside messages out of the tab order, and size changes of the content. */
export function useObservers(
  runtime: TranscriptRuntime,
  latest: RefObject<TranscriptSettings>,
  isEmpty: boolean,
) {
  useLayoutEffect(() => {
    const feed = runtime.feed.current;
    return feed ? runtime.tabbables.observe(feed) : undefined;
  }, [runtime, isEmpty]);
  useEffect(
    () => runtime.watchInterruptions(() => syncWithScroll(runtime, latest.current)),
    [runtime, latest],
  );
  // Hiding the page cancels a receipt still settling, and showing it again starts a fresh one.
  useEffect(() => {
    const document = runtime.viewport.current?.ownerDocument;
    const sync = () => syncWithScroll(runtime, latest.current);
    document?.addEventListener('visibilitychange', sync);
    return () => document?.removeEventListener('visibilitychange', sync);
  }, [runtime, latest]);
  useEffect(() => {
    const viewport = runtime.viewport.current;
    const view = viewport?.ownerDocument.defaultView;
    if (!viewport || !view || typeof view.ResizeObserver !== 'function') return undefined;
    const observer = new view.ResizeObserver(() => {
      measureWindow(runtime, latest.current);
      runtime.keeper.settle();
      syncWithScroll(runtime, latest.current);
    });
    observer.observe(viewport);
    if (runtime.feed.current) observer.observe(runtime.feed.current);
    return () => observer.disconnect();
  }, [runtime, latest, isEmpty]);
  useEffect(
    () =>
      runtime.registry.listen((key, _entry, previous) => {
        if (!noteMessageChange(runtime, latest.current, { key, previous })) return;
        // A terminal presentation can grow before ResizeObserver gets a chance to measure it.
        measureWindow(runtime, latest.current);
        // The terminal status must commit before an offscreen streaming message can unmount.
        if (latest.current.virtualized) latest.current.requestRender();
      }),
    [runtime, latest],
  );
}
