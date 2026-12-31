import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { elementOf, htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { readRichTextJson } from '../../../test/lab-json.js';
import { collectImports } from '../../../test/module-imports.js';
import {
  editorView,
  getContent,
  installEditorDom,
  pearNote,
  renderEditor,
  sampleDocument,
  selectRange,
  ViewProbe,
} from '../../../test/rich-text-fixtures.js';
import { pause } from '../../../test/timers.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Dialog } from '../dialog/dialog.js';
import { getFieldUndo } from '../field/field.js';
import { Form } from '../form/form.js';
import { InsertMenu } from './insert-menu.js';
import { isRichTextEqual } from './rich-text-document.js';
import {
  createRichTextSchema,
  type RichTextController,
  type RichTextDocument,
  RichTextEditor,
  useRichTextController,
} from './rich-text-editor.js';
import { serializeRichTextHtml } from './rich-text-export.js';

installEditorDom();

/** A ResizeObserver class that records the elements it is asked to observe. */
const recordingObserver = (into: Element[]) =>
  class {
    observe(target: Element) {
      into.push(target);
    }
    unobserve() {}
    disconnect() {}
  };

/** Types at the selection as one editor change. */
const typeText = (typed: string) =>
  act(() => {
    const view = requireDefined(editorView.current);
    view.dispatch(view.state.tr.insertText(typed));
  });

/** A document of one paragraph per line. */
const toParagraphs = (...lines: string[]): RichTextDocument => ({
  type: 'doc',
  content: lines.map((line) => ({
    type: 'paragraph',
    content: [{ type: 'text', text: line }],
  })),
});

/** An editor whose host replaces parts of its value. */
function SharedNotes() {
  const [value, setValue] = useState(toParagraphs('one two', 'three', 'four'));
  return (
    <>
      <RichTextEditor label="Notes" value={value} onChange={setValue}>
        <ViewProbe />
      </RichTextEditor>
      <button
        type="button"
        onClick={() => setValue(toParagraphs('zero', 'one two', 'three and a half', 'FOUR'))}
      >
        Load
      </button>
      <button type="button" onClick={() => setValue(toParagraphs('one TWO', 'FOUR'))}>
        Shorten
      </button>
    </>
  );
}

/** The text around the caret and the caret's place in it. */
const caretText = () => {
  const { $from } = requireDefined(editorView.current).state.selection;
  return [$from.parent.textContent, $from.parentOffset];
};

/** Pastes `data`, by type, into the document. */
function pasteInto(content: HTMLElement, data: Record<string, string>) {
  // user-event's paste carries plain text only.
  // eslint-disable-next-line testing-library/prefer-user-event -- see above
  fireEvent.paste(content, {
    clipboardData: { getData: (type: string) => data[type] ?? '', files: [], items: [] },
  });
}

const customTaskSchema = createRichTextSchema({
  nodes: {
    taskItem: {
      content: 'paragraph block*',
      defining: true,
      attrs: { checked: { default: false } },
      parseDOM: [{ tag: 'li[data-task-custom]', priority: 60 }],
      toDOM: () => ['li', { 'data-task-custom': 'true' }, 0],
    },
  },
});

function createTaskDocument(text = 'Wash'): RichTextDocument {
  return {
    type: 'doc',
    content: [
      {
        type: 'taskList',
        content: [
          {
            type: 'taskItem',
            attrs: { checked: false },
            content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
          },
        ],
      },
    ],
  };
}

/** Exposes the editor's controller to the test. */
function controllerProbe() {
  const seen = createRef<RichTextController>();
  function Probe() {
    // oxlint-disable-next-line react/immutability -- hands the test the controller this render reads
    seen.current = useRichTextController();
    return null;
  }
  return { seen, Probe };
}

function blockTypes(document: RichTextDocument | undefined) {
  return document?.content?.map((block) => block.type);
}

const task = (checked: boolean, text: string) => ({
  type: 'taskItem',
  attrs: { checked },
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const boxes = () => screen.getAllByRole('checkbox', { name: 'Done' });

const link = (text: string, href: string) => ({
  type: 'text',
  text,
  marks: [{ type: 'link', attrs: { href, title: null } }],
});

const before = () => screen.getByRole('button', { name: 'Before' });

const after = () => screen.getByRole('button', { name: 'After' });

const guide = () => screen.getByRole('link', { name: 'Guide' });

const notes = () => screen.getByRole('link', { name: 'Notes' });

const blank = (content: RichTextDocument['content']): RichTextDocument => ({
  type: 'doc',
  content,
});

const validation = () => getContent().closest('.ui-field')?.getAttribute('data-validation');

const filling = () => getContent().closest('.ui-field')?.getAttribute('data-filled');

const field = () => getContent().closest('.ui-field');

const revision = (number: number, text: string): RichTextDocument => ({
  type: 'doc',
  attrs: { revision: number },
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

function LoadableNotes() {
  const [value, setValue] = useState(pearNote);
  return (
    <>
      <RichTextEditor label="Notes" value={value} onChange={setValue}>
        <ViewProbe />
      </RichTextEditor>
      <button type="button" onClick={() => setValue(sampleDocument)}>
        Load
      </button>
    </>
  );
}

const submittedNotes = () =>
  readRichTextJson(String(new FormData(screen.getByRole('form', { name: 'Plan' })).get('notes')));

function submittedEntry(name: string) {
  const form = screen.getByRole<HTMLFormElement>('form', { name: 'Plan' });
  const entry = new FormData(form).get(name);
  return typeof entry === 'string' ? readRichTextJson(entry) : entry;
}

/** Keeps a selection change from the page's listeners, as a browser that reports it late. */
const holdReport = (event: Event) => event.stopImmediatePropagation();

describe('RichTextEditor', () => {
  it('UIC-RICH-TEXT-EDITOR-1.1 UIC-RICH-TEXT-EDITOR-11.2 is a field whose control is a labelled multi-line document', () => {
    const { container } = render(
      <RichTextEditor
        label="Notes"
        description="Shared with the team."
        defaultValue={sampleDocument}
        id="notes"
        className="caller"
        data-testid="probe"
        toolbar={<span>Tools</span>}
      >
        <span>Chrome</span>
      </RichTextEditor>,
    );
    const root = container.querySelector('.ui-field');
    expect(root).toHaveClass('ui-field', 'ui-rich-text-editor', 'caller');
    expect(root).toHaveAttribute('id', 'notes');
    expect(root).toHaveAttribute('data-testid', 'probe');
    const content = getContent();
    expect(content).toHaveAttribute('aria-multiline', 'true');
    expect(content).toHaveAttribute('id', 'notes-control');
    expect(content).toHaveAccessibleDescription('Shared with the team.');
    expect(content).toHaveClass('ui-rich-text-editor__content');
    expect(content.querySelector('h1')).toHaveTextContent('Harvest notes');
    expect(content.querySelector('strong')).toHaveTextContent('ripe');
    expectHooksMatchSpec(container, 'RICH-TEXT-EDITOR', {
      slots: ['frame', 'toolbar', 'surface', 'content'],
      callerAttributes: ['data-testid'],
    });
  });

  it("UIC-RICH-TEXT-EDITOR-12.1 UIC-RICH-TEXT-EDITOR-12.2 marks the host's blocks and keeps scrollbars beside the surface", () => {
    const value: RichTextDocument = {
      type: 'doc',
      content: [paragraph('Plums'), paragraph('Figs'), paragraph('Pears')],
    };
    const { container, rerender } = render(
      <RichTextEditor
        label="Notes"
        value={value}
        blockMarkers={[
          { block: 0, endBlock: 1, severity: 'warning', message: 'Frost expected.' },
          { block: 1, message: 'Blight reported.' },
          { block: 7, message: 'Out of the document.' },
        ]}
      />,
    );
    const blocks = [...getContent().children];
    expect(blocks[0]).toHaveAttribute('data-severity', 'warning');
    expect(blocks[0]).toHaveAttribute('aria-description', 'Frost expected.');
    expect(blocks[1]).toHaveAttribute('data-severity', 'error');
    expect(blocks[1]).toHaveAttribute('aria-description', 'Frost expected. Blight reported.');
    expect(blocks[2]).not.toHaveAttribute('data-severity');
    const body = container.querySelector('.ui-rich-text-editor__body');
    const surface = container.querySelector('.ui-rich-text-editor__surface');
    expect(body).toContainElement(htmlElement(surface));
    expect(body?.querySelector(':scope > .ui-rich-text-editor__scrollbars')).toBeInTheDocument();
    // An unscrolled surface draws no track and no marks.
    expect(container.querySelector('.ui-rich-text-editor__scroll-marker')).toBeNull();
    expectHooksMatchSpec(container, 'RICH-TEXT-EDITOR');
    rerender(<RichTextEditor label="Notes" value={value} />);
    expect(getContent().querySelector('[data-severity]')).toBeNull();
  });

  it('UIC-RICH-TEXT-EDITOR-12.2 watches its block marks with the observers of the window it is drawn in', () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const view = frame.contentWindow;
    if (!view) throw new Error('The frame has no window.');
    const observed: Element[] = [];
    const scriptObserved: Element[] = [];
    Object.assign(view, { ResizeObserver: recordingObserver(observed) });
    vi.stubGlobal('ResizeObserver', recordingObserver(scriptObserved));
    try {
      render(
        createPortal(
          <RichTextEditor
            label="Notes"
            defaultValue={{ type: 'doc', content: [paragraph('Plums')] }}
            blockMarkers={[{ block: 0, message: 'Frost expected.' }]}
          />,
          view.document.body,
        ),
      );
      // The marks follow the document's height and the surface's.
      const content = view.document.querySelector('.ui-rich-text-editor__content');
      expect(observed).toContain(content);
      expect(scriptObserved).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
      frame.remove();
    }
  });

  it('UIC-RICH-TEXT-EDITOR-1.2 keeps the engine inside the component and ships no styles', () => {
    const dir = join(process.cwd(), 'src');
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(
      (file) => /\.tsx?$/.test(file) && !file.includes('.test.'),
    );
    const importers = files.filter((file) =>
      /from '(prosemirror-|@handlewithcare)/.test(readFileSync(join(dir, file), 'utf8')),
    );
    expect(importers.length).toBeGreaterThan(0);
    const owners = [
      join('components', 'rich-text-editor'),
      join('components', 'message-composer', 'rich'),
    ];
    expect(importers.filter((file) => !owners.some((owner) => file.startsWith(owner)))).toEqual([]);
    expect(getContentOf(renderEditor().container)).toHaveClass('ProseMirror');
  });

  it('UIC-RICH-TEXT-EDITOR-1.2 shares one copy of its engine glue with the rich composer', () => {
    const composer = join(process.cwd(), 'src/components/message-composer/rich');
    const sources = readdirSync(composer)
      .filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.'))
      .map((file) => readFileSync(join(composer, file), 'utf8'));
    for (const name of ['decoratePlaceholder', 'useSyncedEditorState', 'toPixels']) {
      expect(sources.filter((source) => source.includes(`function ${name}`))).toEqual([]);
    }
    const editorImports = [
      ...collectImports(join(composer, 'rich-editor.tsx')),
      ...collectImports(join(composer, 'rich-content.tsx')),
    ];
    expect(editorImports).toContain(
      join(process.cwd(), 'src/components/rich-text-editor/rich-text-editor.tsx'),
    );
    expect(editorImports).toContain(join(process.cwd(), 'src/utils/read-line-box.ts'));
    const entry = readFileSync(
      join(process.cwd(), 'src/components/rich-text-editor/index.ts'),
      'utf8',
    );
    expect(entry).not.toMatch(/useSyncedEditorState|decoratePlaceholder|useEditable/);
  });

  it('UIC-RICH-TEXT-EDITOR-1.3 reports each edit as JSON and starts from an empty paragraph', async () => {
    const { user, value } = renderEditor();
    expect(getContent().querySelectorAll('p')).toHaveLength(1);
    await user.click(getContent());
    await user.keyboard('Plums');
    expect(value()).toEqual({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Plums' }] }],
    });
  });

  it('UIC-RICH-TEXT-EDITOR-1.3 reports documents that keep every block an edit leaves alone', async () => {
    const blocks = ['Plums', 'Figs', 'Quinces'].map((text) => ({
      type: 'paragraph',
      content: [{ type: 'text', text }],
    }));
    const start: RichTextDocument = { type: 'doc', content: blocks };
    const { user, value } = renderEditor({ defaultValue: start, children: <ViewProbe /> });
    selectRange(6);
    await user.keyboard('!');
    const first = value();
    expect(first?.content?.[0]?.content?.[0]?.text).toBe('Plums!');
    expect(first?.content?.slice(1)).toEqual(blocks.slice(1));
    expect(first?.content?.[1]).toBe(blocks[1]);
    expect(first?.content?.[2]).toBe(blocks[2]);
    await user.keyboard('?');
    expect(value()?.content?.[2]).toBe(blocks[2]);
    expect(isRichTextEqual(start, { content: blocks.slice(), type: 'doc' })).toBe(true);
    expect(isRichTextEqual(start, requireDefined(first))).toBe(false);
  });

  it('UIC-RICH-TEXT-EDITOR-1.3 throws on a document the schema cannot read', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const bad = { type: 'doc', content: [{ type: 'gallery' }] } as RichTextDocument;
    expect(() => render(<RichTextEditor label="Notes" defaultValue={bad} />)).toThrow(/gallery/);
  });

  it('UIC-RICH-TEXT-EDITOR-1.4 shows the placeholder while the document is empty', async () => {
    const { user, container } = renderEditor({ placeholder: 'Write…' });
    const content = getContent();
    expect(content).toHaveAttribute('aria-placeholder', 'Write…');
    const block = content.querySelector('p');
    expect(block).toHaveClass('ui-rich-text-editor__placeholder');
    expect(block).toHaveAttribute('data-placeholder', 'Write…');
    expectHooksMatchSpec(container, 'RICH-TEXT-EDITOR', { slots: ['placeholder'] });
    await user.click(content);
    await user.keyboard('x');
    expect(content.querySelector('.ui-rich-text-editor__placeholder')).toBeNull();
  });

  it('UIC-RICH-TEXT-EDITOR-1.5 renders the toolbar above the surface and chrome inside it', () => {
    const { container } = renderEditor({
      toolbar: <button type="button">Tool</button>,
      children: <span data-chrome="">Chrome</span>,
    });
    const toolbar = container.querySelector('.ui-rich-text-editor__toolbar');
    expect(toolbar).toContainElement(screen.getByRole('button', { name: 'Tool' }));
    const surface = container.querySelector('.ui-rich-text-editor__surface');
    expect(surface).toHaveStyle({ position: 'relative' });
    expect(surface?.lastElementChild).toHaveAttribute('data-chrome');
    const { Probe } = controllerProbe();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow(/inside a RichTextEditor/);
  });

  it.each([
    ['default', undefined],
    ['extended', createRichTextSchema({ marks: { highlight: { toDOM: () => ['mark', 0] } } })],
  ] as const)(
    'UIC-RICH-TEXT-EDITOR-2.3 draws task items with a checkbox that ticks them in the %s schema',
    async (_name, schema) => {
      const tasks: RichTextDocument = {
        type: 'doc',
        content: [
          {
            type: 'taskList',
            content: [
              {
                type: 'taskItem',
                attrs: { checked: false },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Buy pears' }] }],
              },
            ],
          },
        ],
      };
      const { user, value, container } = renderEditor({ defaultValue: tasks, schema });
      const item = container.querySelector('.ui-rich-text-editor__task-item');
      const box = screen.getByRole('checkbox', { name: 'Done' });
      expect(box).toHaveAccessibleDescription('Buy pears');
      expect(box).not.toBeChecked();
      await user.click(box);
      expect(value()?.content?.[0]?.content?.[0]?.attrs).toEqual({ checked: true });
      expect(item).toHaveAttribute('data-checked', 'true');
      expectHooksMatchSpec(container, 'RICH-TEXT-EDITOR', {
        slots: ['task-item', 'task-checkbox', 'task-content'],
      });
    },
  );

  it('UIC-RICH-TEXT-EDITOR-2.2 UIC-RICH-TEXT-EDITOR-2.3 UIC-RICH-TEXT-EDITOR-10.1 uses a replacement task renderer while editing and serializing', async () => {
    const { user, value } = renderEditor({
      schema: customTaskSchema,
      defaultValue: createTaskDocument(),
      children: <ViewProbe />,
    });
    const item = within(getContent()).getByRole('listitem');
    expect(item).toHaveAttribute('data-task-custom', 'true');
    expect(item).toHaveTextContent('Wash');
    expect(within(item).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(item).not.toHaveClass('ui-rich-text-editor__task-item');
    expect(item.querySelector('.ui-rich-text-editor__task-checkbox')).toBeNull();
    expect(item.querySelector('.ui-rich-text-editor__task-content')).toBeNull();
    selectRange(7);
    await user.keyboard(' now');
    const edited = createTaskDocument('Wash now');
    expect(value()).toEqual(edited);
    expect(item).toHaveTextContent('Wash now');
    expect(serializeRichTextHtml(edited, { schema: customTaskSchema })).toBe(
      '<ul data-type="taskList"><li data-task-custom="true"><p>Wash now</p></li></ul>',
    );
  });

  it('UIC-RICH-TEXT-EDITOR-2.2 UIC-RICH-TEXT-EDITOR-2.3 follows the current task renderer when the schema changes', () => {
    const value = createTaskDocument();
    const { rerender } = render(<RichTextEditor label="Notes" value={value} />);
    expect(screen.getByRole('checkbox', { name: 'Done' })).not.toBeChecked();
    rerender(<RichTextEditor label="Notes" value={value} schema={customTaskSchema} />);
    expect(within(getContent()).getByRole('listitem')).toHaveAttribute('data-task-custom', 'true');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    rerender(<RichTextEditor label="Notes" value={value} />);
    const item = within(getContent()).getByRole('listitem');
    expect(item).not.toHaveAttribute('data-task-custom');
    expect(item).toHaveClass('ui-rich-text-editor__task-item');
    expect(within(item).getByRole('checkbox', { name: 'Done' })).not.toBeChecked();
    expect(item).toHaveTextContent('Wash');
  });

  it('UIC-RICH-TEXT-EDITOR-2.3 keeps task checkboxes read-only in a read-only editor', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const tasks = createTaskDocument();
    render(
      <form aria-label="Plan">
        <RichTextEditor
          label="Notes"
          name="notes"
          defaultValue={tasks}
          isReadOnly
          onChange={onChange}
        />
      </form>,
    );
    const box = screen.getByRole('checkbox', { name: 'Done' });
    expect(box).toHaveAttribute('aria-readonly', 'true');
    await user.tab();
    await user.tab();
    expect(box).toHaveFocus();
    await user.keyboard(' ');
    expect(box).not.toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Plan' });
    expect(JSON.parse(String(new FormData(form).get('notes')))).toEqual(tasks);
  });

  it("UIC-RICH-TEXT-EDITOR-2.3 UIC-RICH-TEXT-EDITOR-4.1 takes a disabled editor's task checkboxes out of the tab sequence", async () => {
    const user = userEvent.setup();
    const tasks: RichTextDocument = {
      type: 'doc',
      content: [{ type: 'taskList', content: [task(true, 'Wash'), task(false, 'Peel')] }],
    };
    const changes: RichTextDocument[] = [];
    const page = (isDisabled: boolean) => (
      <form aria-label="Plan">
        <button type="button">Before</button>
        <RichTextEditor
          label="Notes"
          name="notes"
          defaultValue={tasks}
          isDisabled={isDisabled}
          onChange={(next) => changes.push(next)}
        />
        <button type="button">After</button>
      </form>
    );
    const { rerender } = render(page(false));
    await user.click(htmlElement(boxes()[1]));
    expect(changes.at(-1)?.content?.[0]?.content?.[1]?.attrs).toEqual({ checked: true });
    expect(boxes()[1]).toHaveFocus();
    rerender(page(true));
    for (const box of boxes()) {
      expect(box).toBeDisabled();
      expect(box).not.toHaveAttribute('aria-readonly');
    }
    expect(boxes().map((box) => elementOf(box, 'HTMLInputElement').checked)).toEqual([true, true]);
    await user.click(screen.getByRole('button', { name: 'Before' }));
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Plan' });
    expect(new FormData(form).get('notes')).toBeNull();
    rerender(page(false));
    for (const box of boxes()) expect(box).toBeEnabled();
    await user.click(htmlElement(boxes()[0]));
    expect(changes.at(-1)?.content?.[0]?.content?.[0]?.attrs).toEqual({ checked: false });
  });

  it("UIC-RICH-TEXT-EDITOR-4.1 takes a disabled editor's links out of the tab sequence", async () => {
    const user = userEvent.setup();
    const linked: RichTextDocument = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            link('Guide', 'https://example.com/guide'),
            { type: 'text', text: ' and ' },
            link('Notes', 'https://example.com/notes'),
          ],
        },
      ],
    };
    const page = (lock: { isDisabled?: boolean; isReadOnly?: boolean }) => (
      <>
        <button type="button">Before</button>
        <RichTextEditor label="Notes" defaultValue={linked} {...lock} />
        <button type="button">After</button>
      </>
    );
    const { rerender } = render(page({ isDisabled: true }));
    expect(guide()).toHaveAttribute('href', 'https://example.com/guide');
    await user.click(before());
    await user.tab();
    expect(after()).toHaveFocus();

    rerender(page({ isReadOnly: true }));
    await user.click(before());
    await user.tab();
    expect(getContent()).toHaveFocus();
    await user.tab();
    expect(guide()).toHaveFocus();

    rerender(page({ isDisabled: true }));
    expect(guide()).toHaveAttribute('tabindex', '-1');
    await user.tab();
    expect(after()).toHaveFocus();
    expect(notes()).toHaveAttribute('tabindex', '-1');

    rerender(page({}));
    expect(guide()).not.toHaveAttribute('tabindex');
    await user.click(before());
    await user.tab();
    expect(getContent()).toHaveFocus();
  });

  it('UIC-RICH-TEXT-EDITOR-3.1 runs mark and block shortcuts', async () => {
    const { user, value } = renderEditor();
    await user.click(getContent());
    await user.keyboard('{Control>}b{/Control}bold {Control>}b{/Control}');
    await user.keyboard('{Control>}i{/Control}it{Control>}i{/Control}');
    expect(value()?.content?.[0]?.content).toEqual([
      { type: 'text', text: 'bold ', marks: [{ type: 'bold' }] },
      { type: 'text', text: 'it', marks: [{ type: 'italic' }] },
    ]);
    await user.keyboard('{Control>}{Alt>}2{/Alt}{/Control}');
    expect(value()?.content?.[0]).toMatchObject({ type: 'heading', attrs: { level: 2 } });
    await user.keyboard('{Control>}{Alt>}0{/Alt}{/Control}');
    expect(blockTypes(value())).toEqual(['paragraph']);
  });

  it('UIC-RICH-TEXT-EDITOR-3.1 keeps redo with nothing to redo from undoing under Caps Lock', async () => {
    const { user, value } = renderEditor({
      defaultValue: { type: 'doc', content: [paragraph('Pick pears')] },
      children: <ViewProbe />,
    });
    selectRange(11);
    await user.keyboard(' now');
    // Caps Lock on: the browser reports the lower-case letter with Shift held, as user-event does.
    const capsRedo = '{Control>}{Shift>}z{/Shift}{/Control}';
    await user.keyboard(capsRedo);
    expect(value()?.content?.[0]?.content).toEqual([{ type: 'text', text: 'Pick pears now' }]);
    await user.keyboard('{Control>}z{/Control}');
    expect(value()?.content?.[0]?.content).toEqual([{ type: 'text', text: 'Pick pears' }]);
    await user.keyboard(capsRedo);
    expect(value()?.content?.[0]?.content).toEqual([{ type: 'text', text: 'Pick pears now' }]);
  });

  it('UIC-RICH-TEXT-EDITOR-3.2 turns Markdown shortcuts into blocks and marks', async () => {
    const { user, value } = renderEditor();
    await user.click(getContent());
    await user.keyboard('# Title{Enter}');
    await user.keyboard('> quoted');
    expect(blockTypes(value())).toEqual(['heading', 'blockquote']);
    await user.keyboard('{Enter}{Enter}1. one{Enter}{Enter}[[x] done');
    expect(blockTypes(value())).toEqual(['heading', 'blockquote', 'orderedList', 'taskList']);
    expect(value()?.content?.[3]?.content?.[0]?.attrs).toEqual({ checked: true });
    await user.keyboard('{Enter}{Enter}a **b** ~~c~~ `d`');
    expect(value()?.content?.[4]?.content).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'text', text: 'b', marks: [{ type: 'bold' }] },
      { type: 'text', text: ' ' },
      { type: 'text', text: 'c', marks: [{ type: 'strike' }] },
      { type: 'text', text: ' ' },
      { type: 'text', text: 'd', marks: [{ type: 'code' }] },
    ]);
  });

  it('UIC-RICH-TEXT-EDITOR-3.2 keeps the marks and inline nodes inside text a shortcut wraps', async () => {
    const { user, value } = renderEditor();
    await user.click(getContent());
    await user.keyboard('*see {Control>}b{/Control}code{Control>}b{/Control} here*');
    expect(value()?.content?.[0]?.content).toEqual([
      { type: 'text', text: 'see ', marks: [{ type: 'italic' }] },
      { type: 'text', text: 'code', marks: [{ type: 'bold' }, { type: 'italic' }] },
      { type: 'text', text: ' here', marks: [{ type: 'italic' }] },
    ]);
    await user.keyboard('{Enter}~~one{Shift>}{Enter}{/Shift}two~~');
    const struck = value()?.content?.[1]?.content;
    expect(struck?.map((node) => node.type)).toEqual(['text', 'hardBreak', 'text']);
    expect(struck?.map((node) => node.text)).toEqual(['one', undefined, 'two']);
    expect(struck?.[2]?.marks).toEqual([{ type: 'strike' }]);
  });

  it('UIC-RICH-TEXT-EDITOR-3.2 starts a numbered list at a typed number of up to nine digits', async () => {
    const { user, value } = renderEditor();
    await user.click(getContent());
    await user.keyboard('99999999999999999999. ');
    expect(blockTypes(value())).toEqual(['paragraph']);
    await user.keyboard('{Control>}a{/Control}{Backspace}123456789. ');
    expect(value()?.content?.[0]).toMatchObject({
      type: 'orderedList',
      attrs: { start: 123_456_789 },
    });
  });

  it('UIC-RICH-TEXT-EDITOR-3.2 undoes a shortcut with Backspace and leaves code alone', async () => {
    const { user, value } = renderEditor();
    await user.click(getContent());
    await user.keyboard('- ');
    expect(blockTypes(value())).toEqual(['bulletList']);
    await user.keyboard('{Backspace}');
    expect(value()?.content?.[0]).toEqual({
      type: 'paragraph',
      content: [{ type: 'text', text: '- ' }],
    });
    await user.keyboard('{Control>}a{/Control}{Backspace}``` **x**');
    expect(value()?.content?.[0]).toEqual({
      type: 'codeBlock',
      content: [{ type: 'text', text: '**x**' }],
    });
  });

  it('UIC-RICH-TEXT-EDITOR-3.3 splits, nests and lifts list items and inserts hard breaks', async () => {
    const { user, value } = renderEditor();
    await user.click(getContent());
    await user.keyboard('- one{Enter}two{Tab}');
    const list = value()?.content?.[0];
    expect(list?.content).toHaveLength(1);
    expect(list?.content?.[0]?.content?.[1]?.type).toBe('bulletList');
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(value()?.content?.[0]?.content).toHaveLength(2);
    await user.keyboard('{Enter}{Enter}line{Shift>}{Enter}{/Shift}break');
    expect(value()?.content?.[1]?.content).toEqual([
      { type: 'text', text: 'line' },
      { type: 'hardBreak' },
      { type: 'text', text: 'break' },
    ]);
  });

  it.each([
    ['typed text', 'X', 'Pick pearsX'],
    ['a line break', '{Enter}', 'Pick pears|'],
  ])(
    'UIC-RICH-TEXT-EDITOR-3.5 puts %s at a caret the engine has not seen yet',
    async (_name, keys, expected) => {
      const { user, value } = renderEditor({ defaultValue: pearNote, children: <ViewProbe /> });
      selectRange(1);
      const content = getContent();
      const text = requireDefined(content.querySelector('p')?.firstChild);
      // The browser moves the caret, and the engine commits a render (toggling bold for the next
      // text, twice) before the selection change reaches it.
      act(() => {
        document.getSelection()?.collapse(text, 10);
        for (let press = 0; press < 2; press += 1) {
          const chord = { key: 'b', code: 'KeyB', ctrlKey: true, bubbles: true };
          content.dispatchEvent(new KeyboardEvent('keydown', chord));
        }
      });
      await user.keyboard(keys);
      const blocks = value()?.content?.map((block) => block.content?.[0]?.text ?? '');
      expect(blocks?.join('|')).toBe(expected);
    },
  );

  it('UIC-RICH-TEXT-EDITOR-3.5 keeps a caret key pressed just after focus', async () => {
    const { user, value } = renderEditor({ defaultValue: pearNote });
    await user.tab();
    const content = getContent();
    const text = requireDefined(content.querySelector('p')?.firstChild);
    // End goes down at once, and the browser moves the caret but reports the move only after the
    // editor's check of the selection twenty milliseconds after focus.
    window.addEventListener('selectionchange', holdReport, { capture: true, once: true });
    act(() => {
      content.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      document.getSelection()?.collapse(text, 10);
    });
    await act(() => pause(30));
    await user.keyboard('X');
    expect(value()?.content?.[0]?.content?.[0]?.text).toBe('Pick pearsX');
  });

  it('UIC-RICH-TEXT-EDITOR-3.4 undoes and redoes edits', async () => {
    const { user, value } = renderEditor({ defaultValue: pearNote, children: <ViewProbe /> });
    selectRange(11);
    await user.keyboard(' now');
    expect(value()?.content?.[0]?.content?.[0]?.text).toBe('Pick pears now');
    await user.keyboard('{Control>}z{/Control}');
    expect(value()?.content?.[0]?.content?.[0]?.text).toBe('Pick pears');
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(value()?.content?.[0]?.content?.[0]?.text).toBe('Pick pears now');
  });

  it('UIC-RICH-TEXT-EDITOR-3.4 UIC-RICH-TEXT-EDITOR-4.2 UIC-FIELD-5.3 keeps one history for edits, outside changes and the field undo', async () => {
    const user = userEvent.setup();
    render(<LoadableNotes />);
    const paragraph = getContent().querySelector('p');
    await user.click(screen.getByRole('button', { name: 'Load' }));
    expect(getContent().querySelector('h1')).toHaveTextContent('Harvest notes');
    expect(paragraph?.isConnected).toBe(false);
    // The same document again is no further step.
    await user.click(screen.getByRole('button', { name: 'Load' }));
    expect(getContent().querySelector('h1')).toHaveTextContent('Harvest notes');
    expect(getFieldUndo(getContent())?.canUndo).toBe(true);
    await user.click(getContent());
    await user.keyboard('{Control>}z{/Control}');
    expect(getContent()).toHaveTextContent(/^Pick pears$/);
    const undo = getFieldUndo(getContent());
    expect([undo?.canUndo, undo?.canRedo]).toEqual([false, true]);
    act(() => undo?.redo());
    expect(getContent().querySelector('h1')).toHaveTextContent('Harvest notes');
    act(() => getFieldUndo(getContent())?.undo());
    expect(getContent()).toHaveTextContent(/^Pick pears$/);
  });

  it('UIC-RICH-TEXT-EDITOR-3.4 takes a paste back on its own, apart from the typing around it', async () => {
    const { user, value } = renderEditor({ children: <ViewProbe /> });
    const text = () => value()?.content?.[0]?.content?.[0]?.text;
    selectRange(1);
    typeText('abc ');
    pasteInto(getContent(), { 'text/plain': 'PASTED' });
    typeText(' xyz');
    expect(text()).toBe('abc PASTED xyz');
    await user.keyboard('{Control>}z{/Control}');
    expect(text()).toBe('abc PASTED');
    await user.keyboard('{Control>}z{/Control}');
    expect(text()).toBe('abc ');
  });

  it('UIC-RICH-TEXT-EDITOR-3.4 UIC-RICH-TEXT-EDITOR-4.2 undoes a restore, bringing the edits back', async () => {
    const { user } = renderEditor({
      showRestoreButton: true,
      defaultValue: pearNote,
      children: <ViewProbe />,
    });
    selectRange(11);
    await user.keyboard('!');
    await user.click(screen.getByRole('button', { name: 'Restore Notes' }));
    expect(getContent()).toHaveTextContent(/^Pick pears$/);
    act(() => getFieldUndo(getContent())?.undo());
    expect(getContent()).toHaveTextContent(/^Pick pears!$/);
    expect(getContent().closest('.ui-field')).toHaveAttribute('data-dirty', 'true');
  });

  it('UIC-RICH-TEXT-EDITOR-4.1 refuses edits while read-only and leaves a disabled editor out of the tab order', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender, container } = render(
      <RichTextEditor label="Notes" defaultValue={pearNote} isReadOnly onChange={onChange} />,
    );
    const content = getContent();
    expect(content).toHaveAttribute('contenteditable', 'false');
    expect(content).toHaveAttribute('aria-readonly', 'true');
    expect(content).toHaveAttribute('tabindex', '0');
    expect(content).toHaveAttribute('data-readonly', 'true');
    await user.click(content);
    await user.keyboard('x');
    expect(onChange).not.toHaveBeenCalled();
    expectHooksMatchSpec(container, 'RICH-TEXT-EDITOR');
    rerender(<RichTextEditor label="Notes" defaultValue={pearNote} isDisabled />);
    expect(getContent()).toHaveAttribute('aria-disabled', 'true');
    expect(getContent()).not.toHaveAttribute('tabindex');
    expect(getContent()).toHaveAttribute('data-disabled', 'true');
  });

  it('UIC-RICH-TEXT-EDITOR-4.1 marks an invalid field and a required empty one', () => {
    const { rerender } = render(
      <RichTextEditor
        label="Notes"
        defaultValue={pearNote}
        validate={() => ({ severity: 'error', message: 'Too short.' })}
      />,
    );
    expect(getContent()).toHaveAttribute('aria-invalid', 'true');
    expect(getContent()).toHaveAccessibleErrorMessage('Too short.');
    rerender(<RichTextEditor key="required" label="Notes" isRequired />);
    expect(getContent()).toHaveAttribute('aria-required', 'true');
    expect(getContent().closest('.ui-field')).toHaveAttribute('data-validation', 'invalid');
  });

  it('UIC-RICH-TEXT-EDITOR-4.1 counts a document of blank structure as empty, but not one with a divider or an atom', () => {
    const empty = { type: 'paragraph' };
    const spaces = { type: 'paragraph', content: [{ type: 'text', text: '  ' }] };
    const blanks = [
      blank([empty, empty]),
      blank([{ type: 'blockquote', content: [empty] }, empty]),
      blank([{ type: 'bulletList', content: [{ type: 'listItem', content: [empty] }] }]),
      blank([{ type: 'paragraph', content: [{ type: 'hardBreak' }, { type: 'hardBreak' }] }]),
      blank([spaces, { type: 'codeBlock', content: [{ type: 'text', text: '\n ' }] }]),
    ];
    const schema = createRichTextSchema({
      nodes: { pin: { group: 'inline', inline: true, atom: true, toDOM: () => ['span', 0] } },
    });
    const filled: Array<[RichTextDocument, typeof schema | undefined]> = [
      [blank([empty, { type: 'horizontalRule' }]), undefined],
      [blank([{ type: 'paragraph', content: [{ type: 'pin' }] }]), schema],
      [blank([empty, { type: 'paragraph', content: [{ type: 'text', text: ' a' }] }]), undefined],
    ];
    const { rerender } = render(<RichTextEditor label="Notes" isRequired />);
    expect(filling()).toBeNull();
    for (const [index, document] of blanks.entries()) {
      rerender(
        <RichTextEditor key={`blank ${index}`} label="Notes" isRequired defaultValue={document} />,
      );
      expect(validation()).toBe('invalid');
      expect(filling()).toBeNull();
    }
    for (const [index, [document, custom]] of filled.entries()) {
      rerender(
        <RichTextEditor
          key={`filled ${index}`}
          label="Notes"
          isRequired
          schema={custom}
          defaultValue={document}
        />,
      );
      expect(validation()).toBe('valid');
      expect(filling()).toBe('true');
    }
  });

  it('UIC-RICH-TEXT-EDITOR-4.1 keeps a required editor empty after Enter alone, blocking the submit', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const page = (isRequired: boolean) => (
      <Form aria-label="Plan" validationMode="immediate" onSubmit={onSubmit}>
        <RichTextEditor label="Notes" isRequired={isRequired} />
        <button type="submit">Submit</button>
      </Form>
    );
    const { rerender } = render(page(true));
    await user.click(getContent());
    await user.keyboard('{Enter}{Enter}');
    expect(getContent().querySelectorAll('p')).toHaveLength(3);
    expect(field()).toHaveAttribute('data-validation', 'invalid');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(getContent());
    await user.keyboard('Figs');
    expect(field()).toHaveAttribute('data-validation', 'valid');
    await user.keyboard('{Control>}a{/Control}{Backspace}');
    expect(field()).toHaveAttribute('data-validation', 'invalid');
    rerender(page(false));
    expect(field()).not.toHaveAttribute('data-validation', 'invalid');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'an online sheet',
      '<table><tbody><tr><td>Pear</td><td>10</td><td><b>20</b></td></tr><tr><td>Plum</td><td>3</td><td>4</td></tr></tbody></table>',
      ['Pear\t10\t20', 'Plum\t3\t4'],
    ],
    [
      'a desktop sheet, with text before it',
      '<html><body>\n<p>Stock</p>\n<table>\n <tr>\n  <td>Pear</td>\n  <td><p>10</p><p>kg</p></td>\n </tr>\n</table>\n</body></html>',
      ['Stock', 'Pear\t10 kg'],
    ],
    ['rows without their table', '<tr><td>Pear</td><td>10</td></tr>', ['Pear\t10']],
  ])('UIC-RICH-TEXT-EDITOR-2.4 pastes the rows of %s as lines', (_name, html, lines) => {
    const { value } = renderEditor({ children: <ViewProbe /> });
    selectRange(1);
    pasteInto(getContent(), { 'text/html': html, 'text/plain': 'unused' });
    const read = (value()?.content ?? []).map((block) =>
      (block.content ?? []).map((part) => part.text).join(''),
    );
    expect(read).toEqual(lines);
  });

  it('UIC-RICH-TEXT-EDITOR-2.4 leaves a table to a schema that reads tables', () => {
    const schema = createRichTextSchema({
      nodes: {
        table: {
          group: 'block',
          content: 'row+',
          defining: true,
          parseDOM: [{ tag: 'table' }],
          toDOM: () => ['table', ['tbody', 0]],
        },
        row: { content: 'paragraph+', parseDOM: [{ tag: 'tr' }], toDOM: () => ['tr', 0] },
      },
    });
    const { value } = renderEditor({ schema, children: <ViewProbe /> });
    selectRange(1);
    pasteInto(getContent(), {
      'text/html':
        '<p>Stock</p><table><tr><td><p>Pear</p></td><td><p>10</p></td></tr></table><p>End</p>',
    });
    expect(value()?.content?.map(({ type }) => type)).toEqual(['paragraph', 'table', 'paragraph']);
  });

  it('UIC-RICH-TEXT-EDITOR-4.4 lets an Escape it did not use close the dialog around it', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Dialog isOpen title="Edit" onOpenChange={onOpenChange}>
        <RichTextEditor label="Notes">
          <InsertMenu />
        </RichTextEditor>
      </Dialog>,
    );
    await user.keyboard('/');
    expect(await screen.findByRole('listbox', { hidden: true })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('UIC-RICH-TEXT-EDITOR-4.2 keeps the caret when another part of the document changes', async () => {
    const user = userEvent.setup();
    render(<SharedNotes />);
    selectRange(4);
    expect(caretText()).toEqual(['one two', 3]);
    act(() => screen.getByRole('button', { name: 'Shorten' }).click());
    expect(getContent()).toHaveTextContent('one TWOFOUR');
    expect(caretText()).toEqual(['one TWO', 3]);
    await user.click(screen.getByRole('button', { name: 'Load' }));
    expect(getContent()).toHaveTextContent('zeroone twothree and a halfFOUR');
  });

  it('UIC-RICH-TEXT-EDITOR-4.2 commits on blur and restores the committed document', async () => {
    const onCommit = vi.fn();
    const { user, container } = renderEditor({
      defaultValue: pearNote,
      onCommit,
      children: <ViewProbe />,
    });
    selectRange(11);
    await user.keyboard('!');
    act(() => getContent().blur());
    fireEvent.blur(getContent());
    expect(onCommit).toHaveBeenCalledWith(
      expect.objectContaining({ content: [expect.objectContaining({ type: 'paragraph' })] }),
    );
    expect(onCommit.mock.calls.at(-1)?.[0].content[0].content[0].text).toBe('Pick pears!');
    expect(container.querySelector('.ui-field')).not.toHaveAttribute('data-dirty');
  });

  it('UIC-RICH-TEXT-EDITOR-4.2 UIC-FIELD-1.11 reaches the restore button by Tab and commits on leaving the field', async () => {
    const onCommit = vi.fn();
    const { user } = renderEditor({
      showRestoreButton: true,
      defaultValue: pearNote,
      onCommit,
      children: <ViewProbe />,
    });
    selectRange(11);
    await user.keyboard('!');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Restore Notes' })).toHaveFocus();
    expect(onCommit).not.toHaveBeenCalled();
    await user.tab();
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0]?.[0].content[0].content[0].text).toBe('Pick pears!');
  });

  it('UIC-RICH-TEXT-EDITOR-4.2 offers restore while the document differs from the committed one', async () => {
    const { user } = renderEditor({
      showRestoreButton: true,
      defaultValue: pearNote,
      committedValue: pearNote,
      children: <ViewProbe />,
    });
    selectRange(11);
    await user.keyboard('!');
    await user.click(screen.getByRole('button', { name: /Restore/ }));
    expect(getContent()).toHaveTextContent(/^Pick pears$/);
  });

  it('UIC-RICH-TEXT-EDITOR-5.2 UIC-RICH-TEXT-EDITOR-5.3 gives chrome a controller that reflects the selection and runs commands', async () => {
    const { seen, Probe } = controllerProbe();
    const { value } = renderEditor({
      defaultValue: pearNote,
      children: (
        <>
          <ViewProbe />
          <Probe />
        </>
      ),
    });
    const bold = { type: 'toggle-mark', mark: 'bold' } as const;
    expect(seen.current?.isEditable).toBe(true);
    expect(seen.current?.isSelectionEmpty).toBe(true);
    selectRange(1, 5);
    expect(seen.current?.isSelectionEmpty).toBe(false);
    expect(seen.current?.supports(bold)).toBe(true);
    expect(seen.current?.supports({ type: 'toggle-mark', mark: 'shiny' })).toBe(false);
    expect(seen.current?.can(bold)).toBe(true);
    expect(seen.current?.isActive(bold)).toBe(false);
    act(() => void seen.current?.run(bold));
    expect(value()?.content?.[0]?.content?.[0]).toEqual({
      type: 'text',
      text: 'Pick',
      marks: [{ type: 'bold' }],
    });
    expect(seen.current?.isActive(bold)).toBe(true);
    act(() => void seen.current?.run({ type: 'set-link', href: '/pick' }));
    expect(seen.current?.link).toBe('/pick');
    act(() => seen.current?.focus());
    expect(getContent()).toHaveFocus();
  });

  it('UIC-RICH-TEXT-EDITOR-5.2 refuses commands in a read-only editor', () => {
    const { seen, Probe } = controllerProbe();
    render(
      <RichTextEditor label="Notes" defaultValue={pearNote} isReadOnly>
        <Probe />
      </RichTextEditor>,
    );
    const bold = { type: 'toggle-mark', mark: 'bold' } as const;
    expect(seen.current?.isEditable).toBe(false);
    expect(seen.current?.can(bold)).toBe(false);
    expect(seen.current?.run(bold)).toBe(false);
  });

  it('UIC-RICH-TEXT-EDITOR-4.2 replaces the root attributes with the document, as one undo step', async () => {
    const user = userEvent.setup();
    const schema = createRichTextSchema({
      nodes: { doc: { content: 'block+', attrs: { revision: { default: 1 } } } },
    });
    const committed = revision(1, 'abc');
    const changes: RichTextDocument[] = [];
    function Controlled() {
      const [value, setValue] = useState(committed);
      return (
        <form aria-label="Plan">
          <RichTextEditor
            showRestoreButton
            label="Notes"
            name="notes"
            schema={schema}
            committedValue={committed}
            value={value}
            onChange={(next) => {
              changes.push(next);
              setValue(next);
            }}
          >
            <ViewProbe />
          </RichTextEditor>
          <button type="button" onClick={() => setValue(revision(2, 'abc'))}>
            Load
          </button>
        </form>
      );
    }
    render(<Controlled />);
    await user.click(screen.getByRole('button', { name: 'Load' }));
    expect(submittedNotes()).toEqual(revision(2, 'abc'));
    selectRange(4);
    await user.keyboard('!');
    expect(changes.at(-1)).toEqual(revision(2, 'abc!'));
    expect(submittedNotes()).toEqual(revision(2, 'abc!'));
    await user.keyboard('{Control>}z{/Control}');
    expect(changes.at(-1)).toEqual(revision(2, 'abc'));
    await user.keyboard('{Control>}z{/Control}');
    expect(changes.at(-1)).toEqual(revision(1, 'abc'));
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(changes.at(-1)).toEqual(revision(2, 'abc'));
    await user.click(screen.getByRole('button', { name: 'Restore Notes' }));
    expect(submittedNotes()).toEqual(revision(1, 'abc'));
    selectRange(4);
    await user.keyboard('?');
    expect(changes.at(-1)).toEqual(revision(1, 'abc?'));
  });

  it('UIC-RICH-TEXT-EDITOR-2.2 edits documents of a caller schema', async () => {
    const schema = createRichTextSchema({
      marks: { highlight: { parseDOM: [{ tag: 'mark' }], toDOM: () => ['mark', 0] } },
    });
    const highlighted: RichTextDocument = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Bright', marks: [{ type: 'highlight' }] }],
        },
      ],
    };
    const { user, value } = renderEditor({ schema, defaultValue: highlighted });
    expect(getContent().querySelector('mark')).toHaveTextContent('Bright');
    await user.click(getContent());
    await user.keyboard('{Control>}a{/Control}x');
    expect(value()?.content?.[0]?.content?.[0]?.text).toBe('x');
  });

  it('UIC-RICH-TEXT-EDITOR-11.1 names the document by its label in every layout', () => {
    render(<RichTextEditor label="Summary" labelLayout="control-only" defaultValue={pearNote} />);
    expect(screen.getByRole('textbox', { name: 'Summary' })).toHaveAttribute(
      'aria-label',
      'Summary',
    );
  });
  describe('UIC-RICH-TEXT-EDITOR-4.3 form value', () => {
    it('submits the document as JSON under its name, following edits, undo, restore and reset', async () => {
      const user = userEvent.setup();
      render(
        <form aria-label="Plan">
          <RichTextEditor
            showRestoreButton
            label="Notes"
            name="notes"
            committedValue={pearNote}
            defaultValue={pearNote}
          >
            <ViewProbe />
          </RichTextEditor>
          <button type="reset">Reset</button>
        </form>,
      );
      expect(submittedEntry('notes')).toEqual(pearNote);
      selectRange(11);
      await user.keyboard(' now');
      expect(submittedEntry('notes')).toEqual({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Pick pears now' }] }],
      });
      await user.keyboard('{Control>}z{/Control}');
      expect(submittedEntry('notes')).toEqual(pearNote);
      await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
      await user.click(screen.getByRole('button', { name: 'Restore Notes' }));
      expect(submittedEntry('notes')).toEqual(pearNote);
      selectRange(11);
      await user.keyboard('!');
      await user.click(screen.getByRole('button', { name: 'Reset' }));
      await waitFor(() => expect(submittedEntry('notes')).toEqual(pearNote));
    });

    it('keeps the structure of every block and mark', () => {
      render(
        <form aria-label="Plan">
          <RichTextEditor label="Notes" name="notes" defaultValue={sampleDocument} />
        </form>,
      );
      expect(submittedEntry('notes')).toEqual(sampleDocument);
    });

    it('follows a value set from outside', async () => {
      const user = userEvent.setup();
      const other: RichTextDocument = {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Figs' }] },
        ],
      };
      function Controlled() {
        const [value, setValue] = useState(pearNote);
        return (
          <form aria-label="Plan">
            <RichTextEditor label="Notes" name="notes" value={value} onChange={setValue} />
            <button type="button" onClick={() => setValue(other)}>
              Replace
            </button>
          </form>
        );
      }
      render(<Controlled />);
      await user.click(screen.getByRole('button', { name: 'Replace' }));
      expect(submittedEntry('notes')).toEqual(other);
    });

    it('submits a read-only editor and leaves out a disabled or unnamed one', () => {
      render(
        <form aria-label="Plan">
          <RichTextEditor label="Notes" name="notes" defaultValue={pearNote} isReadOnly />
          <RichTextEditor label="Draft" name="draft" defaultValue={pearNote} isDisabled />
          <fieldset disabled>
            <RichTextEditor label="Summary" name="summary" defaultValue={pearNote} />
          </fieldset>
          <RichTextEditor label="Scratch" defaultValue={pearNote} />
        </form>,
      );
      const form = screen.getByRole<HTMLFormElement>('form', { name: 'Plan' });
      expect([...new FormData(form).keys()]).toEqual(['notes']);
    });
  });
});

function getContentOf(container: HTMLElement) {
  return container.querySelector('.ui-rich-text-editor__content');
}
