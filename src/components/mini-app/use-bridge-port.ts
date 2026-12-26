'use client';

import { type RefObject, useEffect, useLayoutEffect, useState } from 'react';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { useLatest } from '../../utils/use-latest.js';

/** The fields of a posted message the bridge reads, each checked before use. */
interface PostedFields {
  type?: unknown;
  height?: unknown;
  value?: unknown;
  message?: unknown;
  visible?: unknown;
  id?: unknown;
  name?: unknown;
  args?: unknown;
}

export const isPosted = (value: unknown): value is PostedFields =>
  typeof value === 'object' && value !== null;

/**
 * Closes the frame's channel when the session unmounts. React removes an unmounted frame from the
 * page before this cleanup runs, while an `Activity` that hides the mini-app leaves the frame, whose
 * document runs on and offers no second channel.
 */
function useClosePortOnUnmount(
  frameRef: RefObject<HTMLIFrameElement | null>,
  portRef: RefObject<MessagePort | null>,
  frameKey: number,
) {
  useEffect(() => {
    const frame = frameRef.current;
    return () => {
      if (frame?.isConnected) return;
      portRef.current?.close();
      portRef.current = null;
    };
  }, [frameRef, portRef, frameKey]);
}

interface BridgePortOptions {
  /** An element that is always drawn; its window is the one the bridge posts to. */
  rootRef: RefObject<HTMLElement | null>;
  frameRef: RefObject<HTMLIFrameElement | null>;
  portRef: RefObject<MessagePort | null>;
  /** Whether the session still waits for its mini-app. */
  isLoading: () => boolean;
  /** Called with the port taken. */
  onConnect: (port: MessagePort) => void;
  /** Reads what arrives on the port taken. */
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- port messages arrive unchecked and are read by readFrameMessage.
  onPortMessage: RefObject<(port: MessagePort, data: unknown) => void>;
}

/**
 * Takes the port the frame's bridge opens: the first `ui-mini-app:connect` message with a port from
 * the frame's window. The bridge is the first script of the vetted document, so its message is posted
 * before any of the mini-app's code runs, and before any document the frame navigates to could post
 * one; messages from one window arrive in the order they were posted, so a later document never
 * reaches the channel.
 *
 * That holds only while it listens before the frame's document runs, so it returns the key of the
 * frame to draw: 0, no frame, until it listens. Server HTML and a tree an `Activity` renders hidden
 * therefore hold no frame, and a frame hidden before its channel arrived is replaced on return.
 */
export function useBridgePort(options: BridgePortOptions): number {
  const { rootRef, frameRef, portRef, onConnect, onPortMessage } = options;
  const [frameKey, setFrameKey] = useState(0);
  const isLoading = useLatest(options.isLoading);
  useLayoutEffect(() => {
    const owner = getOwnerWindow(rootRef.current);
    const onMessage = (event: MessageEvent) => {
      const frameWindow = frameRef.current?.contentWindow;
      if (portRef.current || !frameWindow || event.source !== frameWindow) return;
      const port = event.ports[0];
      if (!port || !isPosted(event.data) || event.data.type !== 'ui-mini-app:connect') return;
      port.onmessage = (message) => onPortMessage.current(port, message.data);
      portRef.current = port;
      onConnect(port);
    };
    owner.addEventListener('message', onMessage);
    if (isLoading.current() && !portRef.current) setFrameKey((key) => key + 1);
    return () => owner.removeEventListener('message', onMessage);
  }, [rootRef, frameRef, portRef, isLoading, onConnect, onPortMessage]);
  useClosePortOnUnmount(frameRef, portRef, frameKey);
  return frameKey;
}
