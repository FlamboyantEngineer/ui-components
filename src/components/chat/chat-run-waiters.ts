// How a running reply waits for the reader: the waiters `waitFor` hands over, and the model's work
// time stopped while one waits (UIC-CHAT-12.17).

import {
  type ChatEngineContext,
  type ChatRun,
  createDeferred,
  type Deferred,
} from './chat-controller-state.js';
import type { ChatReaderResponse } from './chat-reply.js';
import { startWork, stopWork } from './chat-session-info.js';

/** The waiter that hands the response to the part `id` over to `waitFor`. */
export function waiterFor(run: ChatRun, id: string): Deferred<ChatReaderResponse> {
  let waiter = run.waiters.get(id);
  if (!waiter) {
    waiter = createDeferred<ChatReaderResponse>();
    run.waiters.set(id, waiter);
  }
  return waiter;
}

function waitFor(run: ChatRun, id: string): Promise<ChatReaderResponse> {
  const { signal } = run.controller;
  return signal.aborted ? Promise.reject(signal.reason) : waiterFor(run, id).promise;
}

/**
 * Waits for the reader's response to the part `id`, the model's work stopped meanwhile: it goes on
 * once every wait of the run is answered and the run still goes. As `waitFor`'s own promise, an
 * unawaited rejection is not reported as unhandled.
 */
export function waitAsReader(
  engine: ChatEngineContext,
  run: ChatRun,
  id: string,
): Promise<ChatReaderResponse> {
  const { getNow } = engine.getConfig();
  run.readerWaits += 1;
  stopWork(engine, getNow().getTime());
  const waiting = waitFor(run, id).finally(() => {
    run.readerWaits -= 1;
    if (engine.run === run && run.readerWaits === 0) startWork(engine, getNow().getTime());
  });
  waiting.catch(() => {});
  return waiting;
}
