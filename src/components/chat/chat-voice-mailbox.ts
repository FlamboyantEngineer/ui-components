// What the host of a voice session reports through: a mailbox one session owns, which keeps only
// what the controller still has to know until its next write (UIC-CHAT-12.15).

import { type ChatVoiceEvent, isVoiceActive } from './chat-voice-model.js';

/** The most turns and tasks that wait for a write. */
export const mostWaiting = 1024;

/**
 * The most characters a turn still being spoken keeps: far more than anyone says at once. Its start
 * goes first; the final text is the host's.
 */
export const mostPartial = 64 * 1024;

/** `text` with `more` after it, its start let go once it is too long, never inside a letter. */
export function addPartial(text: string, more: string): string {
  const joined = text + more;
  if (joined.length <= mostPartial) return joined;
  // Half goes at once, so a long turn is not moved with every word.
  let from = joined.length - mostPartial / 2;
  const code = joined.charCodeAt(from);
  if (code >= 0xdc_00 && code <= 0xdf_ff) from += 1;
  return joined.slice(from);
}

/** What an event is about: a newer one about the same thing takes the place of an older one. */
function aboutOf(event: ChatVoiceEvent): string {
  switch (event.type) {
    case 'turn-delta':
    case 'turn-text':
    case 'turn-final':
    case 'turn-dropped':
      return `turn:${event.turn}`;
    case 'progress':
      return `task:${event.task}`;
    default:
      return event.type;
  }
}

/** Whether the event is about one turn or task, which keeps its place among the others. */
function isById(event: ChatVoiceEvent): boolean {
  return event.type.startsWith('turn-') || event.type === 'progress';
}

/** Whether the event ends its session. */
function ends(event: ChatVoiceEvent): boolean {
  if (event.type === 'state') return !isVoiceActive(event.state);
  return event.type === 'error' && event.isFatal === true;
}

/** Folds a newer event about the same turn or task into the one that waits. */
function merge(waiting: ChatVoiceEvent, event: ChatVoiceEvent): ChatVoiceEvent {
  // A turn that ended says nothing more.
  if (waiting.type === 'turn-final') return waiting;
  if (event.type === 'turn-delta') {
    if (waiting.type === 'turn-delta' || waiting.type === 'turn-text')
      return { ...waiting, text: addPartial(waiting.text, event.text) };
    // What was dropped is replaced, not gone on with.
    if (waiting.type === 'turn-dropped') return { ...event, type: 'turn-text' };
  }
  return event;
}

/** The events of one session that wait for a write, one for each thing they are about. */
export interface VoiceMailbox {
  readonly session: number;
  /** Takes the event in; `false` once the session is over, or for a new turn or task when full. */
  takeIn(event: ChatVoiceEvent): boolean;
  /** Takes what waits, in order. */
  take(): ChatVoiceEvent[];
  /** Takes nothing more and lets go of what waits: the session is over. */
  close(): void;
  readonly isClosed: boolean;
}

export function createVoiceMailbox(session: number): VoiceMailbox {
  let waiting: ChatVoiceEvent[] = [];
  let isClosed = false;
  return {
    session,
    get isClosed() {
      return isClosed;
    },
    takeIn(event) {
      if (isClosed) return false;
      const about = aboutOf(event);
      const place = waiting.findIndex((entry) => aboutOf(entry) === about);
      const known = waiting[place];
      if (known && isById(event)) {
        waiting[place] = merge(known, event);
        return true;
      }
      if (!known && isById(event) && waiting.length >= mostWaiting) return false;
      if (known) waiting.splice(place, 1);
      isClosed = ends(event);
      waiting.push(event);
      return true;
    },
    take() {
      const taken = waiting;
      waiting = [];
      return taken;
    },
    close() {
      isClosed = true;
      waiting = [];
    },
  };
}
