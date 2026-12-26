'use client';

// The resizer of a static table's column: the table draws its columns as CSS grid tracks, so a
// resize sets the column's track in pixels, by pointer or by keyboard (specs/TABLE.md, UIC-TABLE-4.2).

import {
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { TableStateContext, useFocusRing, useHover, useLocale } from '../../primitives/index.js';
import { readInlineKeys } from '../../utils/arrow-keys.js';
import { clamp } from '../../utils/clamp.js';
import { measureScale } from '../../utils/element-scale.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { useLatest } from '../../utils/use-latest.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { tableHooks as hooks } from './table-hooks.js';

/** How far one arrow key resizes a column, in pixels, as React Aria's resizer did. */
const keyStep = 10;

/** React Aria's minimum of a column that declares none. */
const defaultMinWidth = 75;

interface DragState {
  x: number;
  /** The width the drag began at, kept when it is cancelled. */
  from: number;
  scale: number;
  last: number | null;
}

interface TableColumnResizerProps {
  /** The resizer's own label, which the column's label follows in its accessible name. */
  label: string;
  columnLabelId: string;
  /** The column's pixel width before a resize: its stored or declared pixels, else as drawn. */
  width: number | null;
  minWidth?: number | undefined;
  maxWidth?: number | undefined;
  /**
   * Who keeps the widths: when it changes, or the resizer goes, a resize under way is cancelled,
   * neither kept nor reported.
   */
  owner: object;
  onResize: (width: number) => void;
  onResizeEnd: (width: number) => void;
  /** Drops the preview of a cancelled resize. */
  onResizeCancel: () => void;
}

/** The column header the resizer sits in. */
function findHeader(element: Element | null): HTMLElement | null {
  return element?.closest<HTMLElement>('th, [role="columnheader"]') ?? null;
}

/** The resize session of one column: its live width, bounds, and how a resize goes and ends. */
function useResize(props: TableColumnResizerProps, header: HTMLElement | null) {
  const { minWidth = defaultMinWidth, maxWidth = Number.MAX_SAFE_INTEGER } = props;
  const [resized, setResized] = useState<number | null>(null);
  // A flexible column (`fr`, a percentage or `content`) has no pixels but those it is drawn at.
  const isFlexible = props.width === null;
  const drawn = useElementSize(header, { box: 'border-box', enabled: isFlexible });
  const fit = (width: number) => clamp(Math.round(width), minWidth, maxWidth);
  return {
    resized,
    /** The width the slider tells: the one being set, the column's own, or as drawn. */
    shown: resized ?? props.width ?? (drawn ? fit(drawn.width) : minWidth),
    minWidth,
    maxWidth,
    fit,
    readWidth: () => resized ?? props.width ?? header?.offsetWidth ?? minWidth,
    resize: (width: number) => {
      setResized(width);
      props.onResize(width);
    },
    finish: (width: number) => {
      setResized(null);
      props.onResizeEnd(width);
    },
    cancel: () => {
      setResized(null);
      props.onResizeCancel();
    },
  };
}

type Resize = ReturnType<typeof useResize>;

interface ResizeSession {
  session: WeakKey | null;
  table: { setKeyboardNavigationDisabled: (disabled: boolean) => void } | null;
  cancel: () => void;
}

/**
 * Cancels a keyboard resize when the widths change owner, and when the resizer goes: removing a
 * focused element need not blur it, so navigation is given back here.
 */
function useEndWithOwner(latest: RefObject<ResizeSession>, owner: WeakKey) {
  useLayoutEffect(() => {
    const { session: begun, table: grid, cancel } = latest.current;
    if (begun === null || begun === owner) return;
    grid?.setKeyboardNavigationDisabled(false);
    cancel();
  }, [latest, owner]);
  useEffect(
    () => () => {
      const { session: begun, table: grid, cancel } = latest.current;
      if (begun === null) return;
      grid?.setKeyboardNavigationDisabled(false);
      cancel();
    },
    [latest],
  );
}

/**
 * The resizer's keys: Enter starts a keyboard resize, the arrows step the width while it lasts, and
 * Enter, Escape, Space, Tab or leaving the resizer end it. While it lasts, the grid's arrow keys
 * resize instead of moving focus.
 */
function useResizeKeys(resize: Resize, owner: WeakKey) {
  const table = useContext(TableStateContext);
  const isRtl = useLocale().direction === 'rtl';
  // The owner a keyboard resize began for, while one lasts.
  const [session, setSession] = useState<WeakKey | null>(null);
  // A keyboard resize begun for another owner is over.
  const isResizing = session === owner;
  const setMode = (next: boolean) => {
    setSession(next ? owner : null);
    table?.setKeyboardNavigationDisabled(next);
  };
  const latest = useLatest({
    session,
    table,
    cancel: () => {
      setSession(null);
      resize.cancel();
    },
  });
  useEndWithOwner(latest, owner);
  // Whether an arrow key changed the width since the keyboard resize began.
  const hasStepped = useRef(false);
  /** Keeps and reports the width an arrow key set; ending without one, or with Escape, cancels. */
  const end = (keep: boolean) => {
    setMode(false);
    if (keep && hasStepped.current) resize.finish(resize.readWidth());
    else resize.cancel();
  };
  // A key held on the slider changes its value natively; only the key handling below resizes then.
  const isKeyHeld = useRef(false);
  /** Resizes to a value set without keys, as assistive technology does, and ends the resize. */
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (isKeyHeld.current) return;
    const width = resize.fit(Number(event.target.value));
    if (isResizing) setMode(false);
    resize.resize(width);
    resize.finish(width);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    isKeyHeld.current = true;
    if (!isResizing) {
      if (event.key !== 'Enter' || !isFreeEditKey(event.nativeEvent)) return;
      event.preventDefault();
      if (event.repeat) return;
      hasStepped.current = false;
      resize.resize(resize.readWidth());
      setMode(true);
      return;
    }
    if (event.key === 'Enter' && !isFreeEditKey(event.nativeEvent)) {
      // Ctrl+Enter keeps the width and goes on to the dialog around, which acts on it.
      end(true);
      return;
    }
    const { forward: grow, backward: shrink } = readInlineKeys(isRtl);
    const step = { [grow]: 1, ArrowUp: 1, [shrink]: -1, ArrowDown: -1 }[event.key];
    if (step === undefined && !['Enter', 'Escape', ' ', 'Tab'].includes(event.key)) return;
    if (event.key !== 'Tab') event.preventDefault();
    event.stopPropagation();
    if (step === undefined) {
      // The Enter that began the resize, still held, does not end it.
      if (event.key === 'Enter' && event.repeat) return;
      end(event.key !== 'Escape');
      return;
    }
    hasStepped.current = true;
    resize.resize(resize.fit(resize.readWidth() + step * keyStep));
  };
  const release = () => {
    isKeyHeld.current = false;
  };
  return {
    isRtl,
    onChange,
    onKeyDown,
    onKeyUp: release,
    onBlur: () => {
      release();
      if (isResizing) end(true);
    },
  };
}

/**
 * A column resizer: dragging it, or pressing Enter on its slider and then the arrow keys, sets the
 * column's width in pixels within its bounds, live; releasing, Enter, Escape, Space or Tab keeps
 * it and reports it once.
 */
export function TableColumnResizer(props: TableColumnResizerProps) {
  const id = useId();
  const [handle, setHandle] = useState<HTMLDivElement | null>(null);
  const resize = useResize(props, findHeader(handle));
  const keys = useResizeKeys(resize, props.owner);
  const { hoverProps, isHovered } = useHover({});
  const { focusProps, isFocusVisible } = useFocusRing();
  const pointer = usePointerDrag<HTMLDivElement, DragState>({
    // A new owner, or the resizer going, cancels a drag: its preview is dropped, nothing kept.
    resetKey: props.owner,
    onCancel: () => resize.cancel(),
    cancelsOnUnmount: true,
    cancelsOnEscape: (state) => state.last !== null,
    onStart: (press) => ({
      x: press.clientX,
      from: resize.readWidth(),
      scale: measureScale(findHeader(press.currentTarget)).x,
      last: null,
    }),
    onMove: (move, state) => {
      const delta = ((move.clientX - state.x) / state.scale) * (keys.isRtl ? -1 : 1);
      state.last = resize.fit(state.from + delta);
      resize.resize(state.last);
    },
    // A cancelled drag drops its preview: the column keeps its declared or kept width, unreported.
    onEnd: (_release, state, isCancelled) => {
      if (state.last === null) return;
      if (isCancelled) resize.cancel();
      else resize.finish(state.last);
    },
  });
  return (
    <div
      ref={setHandle}
      {...hoverProps}
      {...pointer}
      onPointerDown={(event) => {
        // A press on the resizer neither sorts nor selects the column.
        event.stopPropagation();
        pointer.onPointerDown(event);
      }}
      onClick={(event) => event.stopPropagation()}
      // A touch drag sideways would be taken as a pan and cancelled (UIC-TABLE-4.2).
      style={{ touchAction: 'none' }}
      {...hooks.slot('resizer', {
        hovered: isHovered,
        resizing: resize.resized !== null,
        focusVisible: isFocusVisible,
      })}
    >
      <VisuallyHidden>
        <input
          {...focusProps}
          type="range"
          id={id}
          aria-label={props.label}
          aria-labelledby={`${id} ${props.columnLabelId}`}
          aria-orientation="horizontal"
          min={resize.minWidth}
          max={resize.maxWidth}
          value={resize.shown}
          onChange={keys.onChange}
          onKeyDown={keys.onKeyDown}
          onKeyUp={keys.onKeyUp}
          onBlur={(event) => {
            focusProps.onBlur?.(event);
            keys.onBlur();
          }}
        />
      </VisuallyHidden>
    </div>
  );
}
