'use client';

// Editing commands, Markdown-style shortcuts and plain-text paste of the rich composer.

import { reactKeys } from '@handlewithcare/react-prosemirror';
import {
  baseKeymap,
  chainCommands,
  exitCode,
  newlineInCode,
  splitBlock,
} from 'prosemirror-commands';
import { closeHistory, history } from 'prosemirror-history';
import { inputRules, textblockTypeInputRule, undoInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import { Fragment, type Node, type Schema, Slice } from 'prosemirror-model';
import {
  type Command,
  EditorState,
  Plugin,
  Selection,
  TextSelection,
  type Transaction,
} from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { historyKeys } from '../../rich-text-editor/history-keys.js';
import { serializeComposerSlice } from './composer-markdown.js';
import { type PillAttributes, readPillAttributes, toPillText } from './composer-schema.js';

/** Whether the caret or selection is in a code block. */
export function isInCode(state: EditorState): boolean {
  return Boolean(state.selection.$from.parent.type.spec.code);
}

/**
 * Wraps the selection in `marker` on both sides, or puts a pair of markers around the caret,
 * keeping the wrapped text selected. In a code block the key does nothing.
 */
function wrapSelection(marker: string): Command {
  return (state, dispatch) => {
    if (isInCode(state)) return true;
    const from = Selection.near(state.doc.resolve(state.selection.from)).from;
    const to = Selection.near(state.doc.resolve(state.selection.to), -1).to;
    if (dispatch) {
      const tr = state.tr.insertText(marker, to).insertText(marker, from);
      const start = from + marker.length;
      tr.setSelection(TextSelection.create(tr.doc, start, to + marker.length));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/** The pill right before (`-1`) or after (`1`) an empty selection, with where it starts. */
export function findAdjacentPill(state: EditorState, side: -1 | 1) {
  const { selection } = state;
  if (!selection.empty) return null;
  const node = side < 0 ? selection.$from.nodeBefore : selection.$from.nodeAfter;
  if (node?.type.name !== 'pill' && node?.type.name !== 'image') return null;
  const from = side < 0 ? selection.from - node.nodeSize : selection.from;
  return { from, to: from + node.nodeSize, label: readPillAttributes(node).label };
}

/** Replaces `from`–`to` with a pill, followed by a space unless one follows already. */
export function replaceWithPill(
  view: EditorView,
  range: { from: number; to: number; advancesCaret?: boolean },
  pill: PillAttributes,
): void {
  const { state } = view;
  const node = state.schema.nodes.pill?.create(pill);
  if (!node) return;
  const after = Math.min(range.to + 1, state.doc.content.size);
  const hasSpaceAfter = state.doc.textBetween(range.to, after, '\n', '\n') === ' ';
  const content = hasSpaceAfter ? [node] : [node, state.schema.text(' ')];
  const tr = state.tr.replaceWith(range.from, range.to, content);
  if (hasSpaceAfter && range.advancesCaret)
    tr.setSelection(TextSelection.create(tr.doc, tr.selection.to + 1));
  view.dispatch(tr.scrollIntoView());
}

/** Puts a pill in place of the selection; in a code block, where pills do not occur, its text. */
export function insertPillAtSelection(view: EditorView, pill: PillAttributes): void {
  const { state } = view;
  if (!isInCode(state)) {
    replaceWithPill(view, state.selection, pill);
    return;
  }
  const text = `${toPillText(pill)} `;
  view.dispatch(state.tr.insertText(text).scrollIntoView());
}

/** Whether the text right before `pos` in its line is a character other than a space. */
function followsWord(state: EditorState, pos: number): boolean {
  const $pos = state.doc.resolve(pos);
  if ($pos.parentOffset === 0) return false;
  return !/\s/.test(state.doc.textBetween(pos - 1, pos, '\n', '\n'));
}

/**
 * Puts pills at the caret, or after the selection, keeping the selected text: a space separates
 * them from a word before them, one separates each from the next, and one follows the last unless
 * a space does already. In a code block, where pills do not occur, they go on a new line after
 * the block. The insertion is one step of the undo history of its own, and the caret ends after
 * the last pill's space.
 */
export function insertPillsAtCaret(view: EditorView, pills: readonly PillAttributes[]): void {
  const { state } = view;
  const { pill: pillType, paragraph } = state.schema.nodes;
  if (!pillType || !paragraph || pills.length === 0) return;
  const space = state.schema.text(' ');
  const nodes = pills.flatMap((pill) => [pillType.create(pill), space]);
  const size = nodes.reduce((total, node) => total + node.nodeSize, 0);
  const $to = Selection.near(state.doc.resolve(state.selection.to), -1).$to;
  const tr = closeHistory(state.tr);
  if ($to.parent.type.spec.code) {
    const at = $to.after();
    tr.insert(at, paragraph.create(null, nodes));
    tr.setSelection(TextSelection.create(tr.doc, at + 1 + size));
  } else {
    const at = $to.pos;
    const hasSpaceAfter = state.doc.textBetween(at, Math.min(at + 1, $to.end()), '\n') === ' ';
    const before = followsWord(state, at) ? [space] : [];
    const content = [...before, ...(hasSpaceAfter ? nodes.slice(0, -1) : nodes)];
    tr.insert(at, content);
    tr.setSelection(TextSelection.create(tr.doc, at + before.length + size));
  }
  view.dispatch(tr.scrollIntoView());
}

/**
 * Reads the browser's selection into the editor when the editor has not heard of its change yet:
 * the browser reports a selection change a moment after the key that moved it, so a key pressed
 * right after (by a quick hand or a script) would act on the old selection. Only a text selection
 * the document can map is read.
 */
export function syncSelectionFromDom(view: EditorView): void {
  const { selection } = view.state;
  const dom = view.dom.ownerDocument.getSelection();
  const { anchorNode, focusNode } = dom ?? {};
  if (!(selection instanceof TextSelection) || !dom || !anchorNode || !focusNode) return;
  if (!view.dom.contains(anchorNode) || !view.dom.contains(focusNode)) return;
  try {
    const anchor = view.posAtDOM(anchorNode, dom.anchorOffset);
    const head = view.posAtDOM(focusNode, dom.focusOffset);
    if (anchor === selection.anchor && head === selection.head) return;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, anchor, head)));
  } catch {
    // A browser selection the document cannot map stays as the editor has it.
  }
}

/** Leaves the last code block for a new line below it when the caret is at its end. */
const leaveCodeBlockAtEnd: Command = (state, dispatch) => {
  const { $head } = state.selection;
  const isAtEnd = $head.parentOffset === $head.parent.content.size;
  if (!isInCode(state) || !isAtEnd || $head.after() !== state.doc.content.size) return false;
  return exitCode(state, dispatch);
};

/** Turns an empty code block back into a line of text. */
const unwrapEmptyCodeBlock: Command = (state, dispatch) => {
  const { $head } = state.selection;
  if (!isInCode(state) || $head.parent.content.size > 0) return false;
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph) return false;
  dispatch?.(state.tr.setBlockType($head.before(), $head.after(), paragraph));
  return true;
};

/** A line break: a new line in a code block, otherwise a new paragraph. */
const breakLine = chainCommands(newlineInCode, splitBlock);

/** Copies text as a paste reads it back, so lines and code blocks survive the way through. */
function createCopyPlugin(): Plugin {
  return new Plugin({
    props: {
      clipboardTextSerializer: (slice, view) => {
        const { $from, $to } = view.state.selection;
        return serializeComposerSlice(slice, {
          startsBlock: $from.parentOffset === 0,
          endsBlock: $to.parentOffset === $to.parent.content.size,
        });
      },
    },
  });
}

/** The editing plugins: node identities, undo history, the code fence rule and the keys. */
export function createComposerPlugins(
  schema: Schema,
  format: 'markdown' | 'plain' = 'markdown',
): Plugin[] {
  if (format === 'plain') {
    return [
      reactKeys(),
      history(),
      keymap({ ...historyKeys, Enter: splitBlock, 'Shift-Enter': splitBlock }),
      keymap(baseKeymap),
    ];
  }
  const { codeBlock } = schema.nodes;
  const rules = codeBlock ? [textblockTypeInputRule(/^```$/, codeBlock)] : [];
  return [
    reactKeys(),
    history(),
    createCopyPlugin(),
    inputRules({ rules }),
    keymap({
      ...historyKeys,
      'Mod-b': wrapSelection('**'),
      'Mod-i': wrapSelection('_'),
      Backspace: chainCommands(undoInputRule, unwrapEmptyCodeBlock),
      ArrowDown: leaveCodeBlockAtEnd,
      Enter: breakLine,
      'Shift-Enter': breakLine,
    }),
    keymap(baseKeymap),
  ];
}

/** A fresh state for `doc`, with its own history, the caret at its end. */
export function createComposerState(doc: Node, plugins: readonly Plugin[]): EditorState {
  return EditorState.create({ doc, plugins, selection: Selection.atEnd(doc) });
}

/**
 * Pastes text as it was copied: in a code block as one run, elsewhere a line per paragraph,
 * keeping every space and tab. Formatting from HTML is dropped, since only the plain text is read.
 */
export function createPlainPaste(state: EditorState, text: string): Transaction {
  const lines = text.replaceAll(/\r\n?/g, '\n').split('\n');
  const paragraph = state.schema.nodes.paragraph;
  if (isInCode(state) || lines.length === 1 || !paragraph) {
    return state.tr.insertText(lines.join('\n')).scrollIntoView();
  }
  const blocks = lines.map((line) => paragraph.create(null, line ? state.schema.text(line) : null));
  const slice = new Slice(Fragment.from(blocks), 1, 1);
  return state.tr.replaceSelection(slice).scrollIntoView();
}

/** Pastes text as it was copied (`createPlainPaste`). */
export function pastePlainText(view: EditorView, text: string): void {
  view.dispatch(createPlainPaste(view.state, text));
}
