'use client';

import { type KeyboardEvent, useMemo } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings, fieldStrings } from '../../core/strings/index.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { getComposedActiveElement } from '../../utils/focus-target.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { stepBeside } from '../../utils/list-moves.js';
import { getOwnerDocument } from '../../utils/owner-window.js';
import { useAnnouncement } from '../../utils/use-announcement.js';
import { useFocusRequest } from '../../utils/use-focus-request.js';
import { useLatest } from '../../utils/use-latest.js';
import {
  readRowStep,
  type RowReorder,
  useRowDrag,
  useRowReorder,
} from '../../utils/use-row-drag.js';
import { type FileUploadMove, moveFileUploadItem } from './file-upload-moves.js';

/** What the listed files' drag and drop and keyboard moves share. */
export interface FileReorder extends RowReorder<Key> {
  /** Moves a file one place by Alt+Arrow keys, keeping focus where it is. */
  step: (id: Key, delta: -1 | 1) => void;
}

interface FileReorderSource {
  files: readonly { id: Key; name: string }[];
  onMove: (move: FileUploadMove) => void;
  isDisabled: boolean;
}

/**
 * The upload's file reordering: each check and move reads the files last rendered, so a file
 * removed or replaced during a drag is never moved, and every move is announced with the file's
 * new position.
 */
export function useFileReorder({ files, onMove, isDisabled }: FileReorderSource) {
  const strings = useText(contentStrings, fieldStrings);
  const requestFocus = useFocusRequest();
  const [announcement, announce] = useAnnouncement();
  const keys = files.map((file) => file.id);
  const move = (fileMove: FileUploadMove) => {
    const file = files.find((candidate) => candidate.id === fileMove.key);
    if (isDisabled || !file) return;
    const position = moveFileUploadItem(files, fileMove).indexOf(file) + 1;
    onMove(fileMove);
    announce(strings.fileMoved(fileNameText(file.name), position, files.length));
  };
  const step = (id: Key, delta: -1 | 1) => {
    const fileMove = stepBeside(keys, id, delta);
    if (!fileMove) return;
    const active = getComposedActiveElement(getOwnerDocument(null));
    move(fileMove);
    // React may detach the focused row to reorder the list; focus goes back to what had it.
    requestFocus(() => (isHTMLElement(active) && active.isConnected ? active : null));
  };
  const rows = useRowReorder({ dragKind: 'file', keys, onMove: move, isDisabled });
  const latestStep = useLatest(step);
  const reorder = useMemo<FileReorder>(
    () => ({ ...rows, step: (id, delta) => latestStep.current(id, delta) }),
    [rows, latestStep],
  );
  return { reorder, announcement };
}

/**
 * A listed file's reordering: it drags from its handle, by pointer or by keyboard and screen reader
 * from the handle's press, takes drops of the upload's other files, and moves one place by
 * Alt+ArrowUp and Alt+ArrowDown from anywhere in its row but a text control.
 */
export function useFileRowDrag({
  id,
  name,
  reorder,
}: {
  id: Key;
  name: string;
  /** `null` while the files do not reorder. */
  reorder: FileReorder | null;
}) {
  const { props, ...row } = useRowDrag({ key: id, textValue: name, reorder });
  const onKeyDownCapture = (event: KeyboardEvent<HTMLLIElement>) => {
    const delta = readRowStep(event);
    if (!delta || !reorder || reorder.isDisabled) return;
    event.preventDefault();
    event.stopPropagation();
    reorder.step(id, delta);
  };
  return { ...row, props: reorder ? { ...props, onKeyDownCapture } : {} };
}
