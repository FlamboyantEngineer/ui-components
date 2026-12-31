// The hooks of the voice controls, shared by their modules (UIC-CHAT-VOICE-3, 4.2).

import { createHooks } from '../../core/hooks.js';

export const meterHooks = createHooks('chat-voice-meter', ['bar']);
export const menuHooks = createHooks('chat-voice-menu', ['menu', 'submenu']);
export const startHooks = createHooks('chat-voice-start');
export const barHooks = createHooks('chat-voice-bar', [
  'words',
  'line',
  'meters',
  'side',
  'glyph',
  'headline',
  'error',
  'progress',
  'spinner',
  'quiet',
  'controls',
  'end',
]);
export const turnsHooks = createHooks('chat-voice-turns', ['turn', 'text', 'status']);
