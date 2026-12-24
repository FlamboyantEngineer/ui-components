// The formatting commands the toolbars, the insert menu and the block menu offer.

import {
  type GlyphComponent,
  ListTaskGlyph,
  QuoteGlyph,
  RedoGlyph,
  UndoGlyph,
} from '../../core/glyphs.js';
import type { TextOfModules } from '../../core/strings.js';
import type { richTextStrings } from '../../core/strings/index.js';
import {
  BoldGlyph,
  CodeBlockGlyph,
  CodeGlyph,
  Heading1Glyph,
  Heading2Glyph,
  Heading3Glyph,
  ItalicGlyph,
  ListBulletGlyph,
  ListNumberedGlyph,
  ParagraphGlyph,
  StrikethroughGlyph,
  UnderlineGlyph,
} from '../../core/text-glyphs.js';
import { type FormatCommandId, formatCommands } from './format-commands.js';
import type { RichTextCommand } from './rich-text-command.js';

/** A command with its label, glyph and shortcut. */
export interface FormatItem {
  id: string;
  label: string;
  icon: GlyphComponent;
  command: RichTextCommand;
  /** The chord that runs it, as `Shortcut` writes chords. */
  shortcut?: string | undefined;
}

type RichTextStrings = TextOfModules<[typeof richTextStrings]>;

function toItem(id: FormatCommandId, label: string, icon: GlyphComponent): FormatItem {
  const { command, keys } = formatCommands[id];
  return { id, label, icon, command, shortcut: keys };
}

export function getMarkItems(strings: RichTextStrings): FormatItem[] {
  return [
    toItem('bold', strings.bold, BoldGlyph),
    toItem('italic', strings.italic, ItalicGlyph),
    toItem('underline', strings.underline, UnderlineGlyph),
    toItem('strike', strings.strikethrough, StrikethroughGlyph),
    toItem('code', strings.inlineCode, CodeGlyph),
  ];
}

/** The text block types: paragraph, headings and code block. */
export function getBlockItems(strings: RichTextStrings): FormatItem[] {
  return [
    toItem('paragraph', strings.paragraph, ParagraphGlyph),
    toItem('heading-1', strings.heading(1), Heading1Glyph),
    toItem('heading-2', strings.heading(2), Heading2Glyph),
    toItem('heading-3', strings.heading(3), Heading3Glyph),
    toItem('code-block', strings.codeBlock, CodeBlockGlyph),
  ];
}

/** The lists and the quote that wrap blocks. */
export function getWrapItems(strings: RichTextStrings): FormatItem[] {
  return [
    toItem('bullet-list', strings.bulletList, ListBulletGlyph),
    toItem('numbered-list', strings.numberedList, ListNumberedGlyph),
    toItem('task-list', strings.taskList, ListTaskGlyph),
    toItem('quote', strings.quote, QuoteGlyph),
  ];
}

/** The commands that undo and redo. */
export function getHistoryItems(strings: RichTextStrings): FormatItem[] {
  return [
    {
      id: 'undo',
      label: strings.undo,
      icon: UndoGlyph,
      shortcut: 'Ctrl+Z',
      command: { type: 'undo' },
    },
    {
      id: 'redo',
      label: strings.redo,
      icon: RedoGlyph,
      shortcut: 'Ctrl+Shift+Z',
      command: { type: 'redo' },
    },
  ];
}
