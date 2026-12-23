import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import {
  getContent,
  installEditorDom,
  selectRange,
  ViewProbe,
} from '../../../test/rich-text-fixtures.js';
import { Dialog } from '../dialog/dialog.js';
import { BlockHandle } from './block-handle.js';
import { InsertMenu } from './insert-menu.js';
import { RichTextEditor } from './rich-text-editor.js';
import { SelectionToolbar } from './selection-toolbar.js';

installEditorDom();

/** An editor as the first field of an open dialog, which focuses the document as it mounts. */
function openInDialog(chrome: ReactNode) {
  render(
    <Dialog isOpen title="Edit the note">
      <RichTextEditor
        label="Notes"
        defaultValue={{
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Pick pears ' }] }],
        }}
      >
        <ViewProbe />
        {chrome}
      </RichTextEditor>
    </Dialog>,
  );
  expect(getContent()).toHaveFocus();
  return userEvent.setup();
}

describe('RichTextEditor chrome of a document focused as it mounts', () => {
  it('UIC-RICH-TEXT-EDITOR-8.1 opens the slash menu', async () => {
    const user = openInDialog(<InsertMenu />);
    selectRange(12);
    await user.keyboard('/quo');
    expect(await screen.findByRole('option', { name: 'Quote', hidden: true })).toBeInTheDocument();
    act(() => getContent().blur());
    expect(screen.queryByRole('option', { hidden: true })).not.toBeInTheDocument();
  });

  it('UIC-RICH-TEXT-EDITOR-7.1 floats the selection toolbar', () => {
    openInDialog(<SelectionToolbar />);
    selectRange(6, 11);
    expect(
      screen.getByRole('toolbar', { name: 'Selection formatting', hidden: true }),
    ).toBeInTheDocument();
  });

  it('UIC-RICH-TEXT-EDITOR-9.1 shows the block handle', () => {
    openInDialog(<BlockHandle />);
    expect(document.querySelector('.ui-block-handle')).toBeInTheDocument();
  });
});
