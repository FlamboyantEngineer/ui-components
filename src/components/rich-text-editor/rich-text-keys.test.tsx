import { describe, expect, it } from 'vitest';
import { getContent, installEditorDom, renderEditor } from '../../../test/rich-text-fixtures.js';
import type { RichTextNode } from './rich-text-document.js';

installEditorDom();

const text = (value: string, marks?: RichTextNode['marks']): RichTextNode =>
  marks ? { type: 'text', text: value, marks } : { type: 'text', text: value };
const item = (type: string, value: string, checked?: boolean): RichTextNode => {
  const node: RichTextNode = { type, content: [{ type: 'paragraph', content: [text(value)] }] };
  if (checked !== undefined) node.attrs = { checked };
  return node;
};

/** Types `keys` into an empty editor and answers its document's blocks. */
async function typed(keys: string) {
  const { user, value, unmount } = renderEditor();
  await user.click(getContent());
  await user.keyboard(keys);
  unmount();
  return value()?.content ?? [];
}

describe('rich text input rules', () => {
  it('UIC-RICH-TEXT-EDITOR-3.2 makes a task of a list item typed as - [ ] or - [x]', async () => {
    expect(await typed('- [[ ] wash')).toEqual([
      { type: 'taskList', content: [item('taskItem', 'wash', false)] },
    ]);
    expect(await typed('- [[x] done')).toEqual([
      { type: 'taskList', content: [item('taskItem', 'done', true)] },
    ]);
  });

  it('UIC-RICH-TEXT-EDITOR-3.2 takes one item of a longer list out as a task, keeping the count', async () => {
    const blocks = await typed('1. one{Enter}two{Enter}[[ ] three{Enter}');
    expect(blocks.slice(0, 2)).toEqual([
      {
        type: 'orderedList',
        attrs: { start: 1 },
        content: [item('listItem', 'one'), item('listItem', 'two')],
      },
      {
        type: 'taskList',
        content: [
          item('taskItem', 'three', false),
          { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] },
        ],
      },
    ]);
  });

  it.each(['src/_a_', 'a,_b_', 'foo`bar`', '` a `', '_ a _'])(
    'UIC-RICH-TEXT-EDITOR-3.2 leaves %s as typed, opened inside a word or around white space',
    async (keys) => {
      expect(await typed(keys)).toEqual([{ type: 'paragraph', content: [text(keys)] }]);
    },
  );

  it('UIC-RICH-TEXT-EDITOR-3.2 wraps marks only between delimiters at word edges', async () => {
    expect(await typed('2*3*4')).toEqual([{ type: 'paragraph', content: [text('2*3*4')] }]);
    expect(await typed('a *b *')).toEqual([{ type: 'paragraph', content: [text('a *b *')] }]);
    expect(await typed('*a **b** c*')).toEqual([
      {
        type: 'paragraph',
        content: [
          text('a ', [{ type: 'italic' }]),
          text('b', [{ type: 'bold' }, { type: 'italic' }]),
          text(' c', [{ type: 'italic' }]),
        ],
      },
    ]);
    expect(await typed('***x*** y')).toEqual([
      {
        type: 'paragraph',
        content: [text('x', [{ type: 'bold' }, { type: 'italic' }]), text(' y')],
      },
    ]);
    expect(await typed('see `a *b*`')).toEqual([
      { type: 'paragraph', content: [text('see '), text('a *b*', [{ type: 'code' }])] },
    ]);
    expect(await typed('(~~old~~)')).toEqual([
      {
        type: 'paragraph',
        content: [text('('), text('old', [{ type: 'strike' }]), text(')')],
      },
    ]);
  });
});
