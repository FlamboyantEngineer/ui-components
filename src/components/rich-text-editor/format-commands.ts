// The formatting commands and their shortcuts, for the keys and for the menus that show them.

import type { RichTextCommand } from './rich-text-command.js';

interface FormatCommand {
  command: RichTextCommand;
  /** The chord that runs it, as `Shortcut` writes chords. */
  keys: string;
}

/** Each formatting command by the id its toolbar and menu items have. */
export const formatCommands = {
  bold: { command: { type: 'toggle-mark', mark: 'bold' }, keys: 'Ctrl+B' },
  italic: { command: { type: 'toggle-mark', mark: 'italic' }, keys: 'Ctrl+I' },
  underline: { command: { type: 'toggle-mark', mark: 'underline' }, keys: 'Ctrl+U' },
  strike: { command: { type: 'toggle-mark', mark: 'strike' }, keys: 'Ctrl+Shift+S' },
  code: { command: { type: 'toggle-mark', mark: 'code' }, keys: 'Ctrl+E' },
  paragraph: { command: { type: 'set-block', node: 'paragraph' }, keys: 'Ctrl+Alt+0' },
  'heading-1': {
    command: { type: 'set-block', node: 'heading', attrs: { level: 1 } },
    keys: 'Ctrl+Alt+1',
  },
  'heading-2': {
    command: { type: 'set-block', node: 'heading', attrs: { level: 2 } },
    keys: 'Ctrl+Alt+2',
  },
  'heading-3': {
    command: { type: 'set-block', node: 'heading', attrs: { level: 3 } },
    keys: 'Ctrl+Alt+3',
  },
  'code-block': { command: { type: 'set-block', node: 'codeBlock' }, keys: 'Ctrl+Alt+C' },
  'numbered-list': { command: { type: 'toggle-wrap', node: 'orderedList' }, keys: 'Ctrl+Shift+7' },
  'bullet-list': { command: { type: 'toggle-wrap', node: 'bulletList' }, keys: 'Ctrl+Shift+8' },
  'task-list': { command: { type: 'toggle-wrap', node: 'taskList' }, keys: 'Ctrl+Shift+9' },
  quote: { command: { type: 'toggle-wrap', node: 'blockquote' }, keys: 'Ctrl+Shift+B' },
} as const satisfies Record<string, FormatCommand>;

export type FormatCommandId = keyof typeof formatCommands;
