'use client';

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { startTimer } from '../../utils/start-timer.js';
import { useLatest } from '../../utils/use-latest.js';
import type { MiniAppState } from './mini-app-document.js';
import { isMiniAppState } from './mini-app-state.js';
import { useFrameLoads } from './use-frame-loads.js';

/** Where a mini-app stands: starting, running, or stopped by an error. */
export type MiniAppStatus = 'loading' | 'ready' | 'error';

/**
 * Why a mini-app reported an error: an uncaught error or rejection in its code (`script`), no
 * `ready` within the timeout (`timeout`), or its frame loading another document (`navigation`).
 */
export type MiniAppErrorKind = 'script' | 'timeout' | 'navigation';

export interface MiniAppError {
  kind: MiniAppErrorKind;
  /** A description for the host's logs, in English. */
  message: string;
}

/**
 * A function the host lends a mini-app. It receives the arguments the mini-app passed (a structured
 * clone) and returns, or resolves to, a value the browser can clone back. A throw or rejection
 * rejects the mini-app's call with the error's message.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters, quality/no-unknown-returns -- the host's own value, passed through unread.
export type MiniAppCapability = (args: unknown) => unknown;

interface MiniAppSessionOptions {
  readyTimeout: number;
  capabilities: Readonly<Record<string, MiniAppCapability>> | undefined;
  onReady: (() => void) | undefined;
  onError: ((error: MiniAppError) => void) | undefined;
  onStateChange: ((state: MiniAppState) => void) | undefined;
}

type FrameMessage =
  | { type: 'ready' }
  | { type: 'resize'; height: number }
  | { type: 'state'; value: unknown }
  | { type: 'error'; message: string }
  | { type: 'focus'; visible: boolean }
  | { type: 'call'; id: number; name: string; args: unknown };

const invalidStateMessage = 'The mini-app saved a state that is not a JSON value; it was dropped.';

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

const isPosted = (value: unknown): value is PostedFields =>
  typeof value === 'object' && value !== null;

/** The message a frame posted, or `undefined` when it is not one the bridge sends. */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- this is the boundary reader: it checks an unchecked value and returns a typed one.
function readFrameMessage(data: unknown): FrameMessage | undefined {
  if (!isPosted(data)) return undefined;
  switch (data.type) {
    case 'ready':
      return { type: 'ready' };
    case 'resize':
      return typeof data.height === 'number' && Number.isFinite(data.height) && data.height >= 0
        ? { type: 'resize', height: data.height }
        : undefined;
    case 'state':
      return { type: 'state', value: data.value };
    case 'error':
      return typeof data.message === 'string'
        ? { type: 'error', message: data.message }
        : undefined;
    case 'focus':
      return typeof data.visible === 'boolean'
        ? { type: 'focus', visible: data.visible }
        : undefined;
    case 'call':
      return typeof data.id === 'number' && typeof data.name === 'string'
        ? { type: 'call', id: data.id, name: data.name, args: data.args }
        : undefined;
    default:
      return undefined;
  }
}

const frameEdges = ['border-top-width', 'border-bottom-width', 'padding-top', 'padding-bottom'];

/**
 * What a border-box frame adds around its document: the borders and padding a host stylesheet
 * gives it, which the `height` attribute then includes. A content-box frame adds nothing.
 */
function measureFrameEdges(frame: HTMLIFrameElement | null): number {
  const style = frame?.ownerDocument.defaultView?.getComputedStyle(frame);
  if (style?.boxSizing !== 'border-box') return 0;
  return frameEdges.reduce(
    (sum, edge) => sum + (Number.parseFloat(style.getPropertyValue(edge)) || 0),
    0,
  );
}

/**
 * Whether the host stylesheet holds `frame` shorter than the `content` it reports, for example with
 * `max-height`, so the mini-app must scroll inside it.
 */
function isFrameCapped(frame: HTMLIFrameElement, content: number): boolean {
  const style = frame.ownerDocument.defaultView?.getComputedStyle(frame);
  const padding = style
    ? (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0)
    : 0;
  return frame.clientHeight - padding + 0.5 < content;
}

function describeError(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** Runs a capability and posts its result or failure back on `port`. */
async function answerCall(
  port: MessagePort,
  call: { id: number; name: string; args: unknown },
  capabilities: Readonly<Record<string, MiniAppCapability>> | undefined,
) {
  const capability =
    capabilities && Object.hasOwn(capabilities, call.name) ? capabilities[call.name] : undefined;
  try {
    if (!capability) throw new Error(`The host offers no capability named "${call.name}".`);
    const value: unknown = await capability(call.args);
    port.postMessage({ id: call.id, ok: true, value });
  } catch (error) {
    port.postMessage({ id: call.id, ok: false, message: describeError(error) });
  }
}

interface FrameScrollCapOptions {
  frameRef: RefObject<HTMLIFrameElement | null>;
  /** The session's channel; a restarted session's new document starts unable to scroll. */
  port: MessagePort | null;
  contentHeightRef: RefObject<number>;
  height: number | undefined;
}

/**
 * Tells the bridge whether its document may scroll. The frame follows its content, so the mini-app
 * scrolls only while the host stylesheet caps the frame; a scrollbar it never needs would narrow its
 * content and so change the height it reports.
 */
function useFrameScrollCap({ frameRef, port, contentHeightRef, height }: FrameScrollCapOptions) {
  /** What the document on `port` was last told; a new channel's document has not been told yet. */
  const toldRef = useRef<{ port: MessagePort | null; scrolls: boolean }>({
    port: null,
    scrolls: false,
  });
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !port || height === undefined) return;
    if (toldRef.current.port !== port) toldRef.current = { port, scrolls: false };
    const told = toldRef.current;
    const check = () => {
      const scrolls = isFrameCapped(frame, contentHeightRef.current);
      if (scrolls === told.scrolls) return;
      told.scrolls = scrolls;
      port.postMessage({ type: 'scroll', enabled: scrolls });
    };
    check();
    // A stylesheet that changes the frame's limits, such as `max-height`, resizes the frame.
    const Observer = frame.ownerDocument.defaultView?.ResizeObserver;
    if (!Observer) return;
    const observer = new Observer(check);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frameRef, port, contentHeightRef, height]);
}

/** Closes the frame's channel when the session unmounts. */
function useClosePortOnUnmount(portRef: RefObject<MessagePort | null>) {
  useEffect(
    () => () => {
      portRef.current?.close();
      portRef.current = null;
    },
    [portRef],
  );
}

interface BridgePortOptions {
  frameRef: RefObject<HTMLIFrameElement | null>;
  portRef: RefObject<MessagePort | null>;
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
 * reaches the channel. It listens from the commit that inserts the frame, before its document runs.
 */
function useBridgePort({ frameRef, portRef, onConnect, onPortMessage }: BridgePortOptions) {
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const owner = frame?.ownerDocument.defaultView;
    if (!frame || !owner) return undefined;
    const onMessage = (event: MessageEvent) => {
      if (portRef.current || event.source !== frame.contentWindow) return;
      const port = event.ports[0];
      if (!port || !isPosted(event.data) || event.data.type !== 'ui-mini-app:connect') return;
      port.onmessage = (message) => onPortMessage.current(port, message.data);
      portRef.current = port;
      onConnect(port);
    };
    owner.addEventListener('message', onMessage);
    return () => owner.removeEventListener('message', onMessage);
  }, [frameRef, portRef, onConnect, onPortMessage]);
}

/**
 * Calls `onTimeout` `readyTimeout` milliseconds after the commit that inserts the frame, and again
 * after each start of a moved frame. The time runs from that commit, as the channel does: the bridge
 * can say `ready` before passive effects run, and a timer started then would give it longer.
 */
function useReadyTimeout(readyTimeout: number, start: number, onTimeout: () => void) {
  const latest = useLatest(onTimeout);
  useLayoutEffect(
    () => startTimer(readyTimeout, () => latest.current()),
    [readyTimeout, start, latest],
  );
}

/**
 * The lifecycle of one mini-app frame: it takes the channel its bridge opens, settles
 * `loading` into `ready` or `error`, follows the height and keyboard focus the frame reports, answers
 * capability calls and closes the channel on unmount.
 */
export function useMiniAppSession(options: MiniAppSessionOptions) {
  const latest = useLatest(options);
  const [status, setStatus] = useState<MiniAppStatus>('loading');
  const [error, setError] = useState<MiniAppError>();
  const [height, setHeight] = useState<number>();
  const [focusVisible, setFocusVisible] = useState(false);
  const statusRef = useRef<MiniAppStatus>('loading');
  const portRef = useRef<MessagePort>(null);
  /** The session's channel as state, so what is kept per session follows a restart. */
  const [port, setPort] = useState<MessagePort | null>(null);
  /** Counts the starts, so the ready timer runs again for each. */
  const [start, setStart] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const contentHeightRef = useRef(0);

  const fail = (next: MiniAppError) => {
    if (statusRef.current === 'error') return;
    statusRef.current = 'error';
    setStatus('error');
    setError(next);
    portRef.current?.close();
    portRef.current = null;
    latest.current.onError?.(next);
  };

  const receive = (port: MessagePort, message: FrameMessage) => {
    switch (message.type) {
      case 'ready':
        if (statusRef.current !== 'loading') return;
        statusRef.current = 'ready';
        setStatus('ready');
        latest.current.onReady?.();
        return;
      case 'resize':
        contentHeightRef.current = message.height;
        setHeight(Math.ceil(message.height + measureFrameEdges(frameRef.current)));
        return;
      case 'state':
        if (isMiniAppState(message.value)) latest.current.onStateChange?.(message.value);
        else latest.current.onError?.({ kind: 'script', message: invalidStateMessage });
        return;
      case 'error':
        if (statusRef.current === 'loading') fail({ kind: 'script', message: message.message });
        else latest.current.onError?.({ kind: 'script', message: message.message });
        return;
      case 'focus':
        setFocusVisible(message.visible);
        return;
      case 'call':
        void answerCall(port, message, latest.current.capabilities);
        return;
    }
  };

  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- port messages arrive unchecked and are read by readFrameMessage.
  const onPortMessage = useLatest((port: MessagePort, data: unknown) => {
    const read = readFrameMessage(data);
    if (read) receive(port, read);
  });
  useBridgePort({ frameRef, portRef, onConnect: setPort, onPortMessage });

  // A moved frame loads its vetted document again: the session starts over on a new channel, which
  // the reloaded bridge opens before the mini-app's code runs, and waits for `ready` again. The new
  // document starts unfocused and unable to scroll, so the per-session state starts over with it.
  const onLoad = useFrameLoads(frameRef, {
    onRestart: () => {
      if (statusRef.current === 'error') return false;
      portRef.current?.close();
      portRef.current = null;
      setPort(null);
      setFocusVisible(false);
      statusRef.current = 'loading';
      setStatus('loading');
      setStart((count) => count + 1);
      return true;
    },
    onNavigation: () =>
      fail({ kind: 'navigation', message: 'The mini-app frame loaded another document.' }),
  });

  useReadyTimeout(options.readyTimeout, start, () => {
    if (statusRef.current !== 'loading') return;
    fail({
      kind: 'timeout',
      message: `The mini-app was not ready within ${options.readyTimeout} ms.`,
    });
  });

  useFrameScrollCap({ frameRef, port, contentHeightRef, height });

  useClosePortOnUnmount(portRef);

  return { status, error, height, focusVisible, frameRef, onLoad };
}
