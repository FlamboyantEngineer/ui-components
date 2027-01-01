'use client';

// Takes files dropped anywhere on the window that no drop area takes, and says so while they are
// dragged over it (UIC-FILE-DROP-OVERLAY-1).

import { type ReactNode, useEffect, useState } from 'react';
import type { GlyphComponent } from '../../core/glyphs.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { Icon } from '../icon/icon.js';
import { Portal } from '../portal/portal.js';
import { fileDropOverlayHooks as hooks } from './file-drop-overlay-hooks.js';

export interface FileDropOverlayProps extends BaseProps, RefProps<HTMLDivElement> {
  /** What a drop does, such as "Drop files to add them", in large type in the middle. */
  message: ReactNode;
  /** Muted words under the message. */
  description?: ReactNode;
  /** A glyph over the message. */
  icon?: GlyphComponent | undefined;
  /** The files and folders dropped on the window that no drop area took. */
  onDrop: (files: File[]) => void;
  /** Takes nothing and shows nothing. */
  isDisabled?: boolean | undefined;
}

/** Whether a drag carries files, which it tells before its drop. */
function carriesFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

/**
 * Whether a drag's event was taken by a place in the page: a drop area takes a drag over it by
 * preventing its default before the window hears it.
 */
function isTakenInPage(event: DragEvent): boolean {
  return event.defaultPrevented;
}

/**
 * A window drop overlay (UIC-FILE-DROP-OVERLAY-1): while files are dragged over the window and no
 * drop area under the pointer takes them, it covers the page with `message`, a polite status that
 * lets the pointer through; files dropped there go to `onDrop`. Drop areas in the page keep theirs.
 */
export function FileDropOverlay(props: FileDropOverlayProps) {
  const { message, description, icon, onDrop, isDisabled = false, className, id, ref } = props;
  const [isDragged, setShown] = useState(false);
  // The root, whose window the overlay listens on.
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const rootRef = useMergedRefs(setRoot, ref);
  const onDropRef = useLatest(onDrop);
  const isShown = isDragged && !isDisabled;
  useEffect(() => {
    if (isDisabled || !root) return undefined;
    const window = getOwnerWindow(root);
    const over = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      if (isTakenInPage(event)) {
        setShown(false);
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      setShown(true);
    };
    const leave = (event: DragEvent) => {
      // The drag left the window: it enters no other element of the page.
      if (event.relatedTarget === null) setShown(false);
    };
    const drop = (event: DragEvent) => {
      setShown(false);
      if (!carriesFiles(event) || isTakenInPage(event)) return;
      event.preventDefault();
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length > 0) onDropRef.current(files);
    };
    const end = () => setShown(false);
    window.addEventListener('dragenter', over);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    window.addEventListener('dragend', end);
    return () => {
      window.removeEventListener('dragenter', over);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
      window.removeEventListener('dragend', end);
    };
  }, [isDisabled, onDropRef, root]);
  return (
    <Portal layer="toast" topLayer={false}>
      <div
        {...hooks.root({ className, props, data: { shown: isShown } })}
        ref={rootRef}
        id={id}
        role="status"
        aria-live="polite"
      >
        {isShown ? (
          <div {...hooks.slot('panel')}>
            {icon ? <Icon {...hooks.slot('icon')} icon={icon} size="lg" /> : null}
            <span {...hooks.slot('message')}>{message}</span>
            {description === undefined ? null : (
              <span {...hooks.slot('description')}>{description}</span>
            )}
          </div>
        ) : null}
      </div>
    </Portal>
  );
}
