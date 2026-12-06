import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Form } from '../../src/components/form/form.js';
import {
  BlockHandle,
  createRichTextSchema,
  FormatToolbar,
  InsertMenu,
  InsertMenuButton,
  type InsertMenuItem,
  type RichTextBlockMarker,
  type RichTextDocument,
  RichTextEditor,
  type RichTextNode,
  SelectionToolbar,
  serializeRichTextHtml,
  serializeRichTextText,
  useRichTextController,
} from '../../src/components/rich-text-editor/index.js';
import { StarGlyph } from '../../src/core/glyphs.js';

function text(value: string, marks?: RichTextNode['marks']): RichTextNode {
  const node: RichTextNode = { type: 'text', text: value };
  if (marks) node.marks = marks;
  return node;
}
const paragraph = (...content: RichTextNode[]) => ({ type: 'paragraph', content });

const recipe: RichTextDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [text('Orchard crumble')] },
    paragraph(
      text('A quick dessert for '),
      text('ripe', [{ type: 'bold' }]),
      text(' apples and pears. See the '),
      text('market notes', [{ type: 'link', attrs: { href: 'https://example.com/market' } }]),
      text(' for varieties.'),
    ),
    { type: 'heading', attrs: { level: 2 }, content: [text('Ingredients')] },
    {
      type: 'bulletList',
      content: ['Four apples', 'Two pears', 'Oats and butter'].map((item) => ({
        type: 'listItem',
        content: [paragraph(text(item))],
      })),
    },
    {
      type: 'taskList',
      content: [
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [paragraph(text('Peel the fruit'))],
        },
        {
          type: 'taskItem',
          attrs: { checked: false },
          content: [paragraph(text('Bake for 30 minutes'))],
        },
      ],
    },
    { type: 'blockquote', content: [paragraph(text('Serve warm.', [{ type: 'italic' }]))] },
  ],
};

export const shortNote: RichTextDocument = {
  type: 'doc',
  content: [paragraph(text('Pick the '), text('pears', [{ type: 'bold' }]), text(' on Friday.'))],
};

/**
 * The short note with a task list and a link, so the read-only and disabled states show their
 * checkboxes and links.
 */
export const taskNote: RichTextDocument = {
  type: 'doc',
  content: [
    ...(shortNote.content ?? []),
    {
      type: 'taskList',
      content: [
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [
            paragraph(
              text('Wash', [
                { type: 'link', attrs: { href: 'https://example.com/wash', title: null } },
              ]),
            ),
          ],
        },
        { type: 'taskItem', attrs: { checked: false }, content: [paragraph(text('Peel'))] },
      ],
    },
  ],
};

const templates: InsertMenuItem[] = [
  {
    id: 'signature',
    label: 'Signature line',
    description: 'Inserts a sign-off',
    keywords: ['sign', 'thanks'],
    command: { type: 'insert-text', text: 'With thanks, the orchard team' },
  },
];

/** The output panels: the document as JSON, HTML and plain text. */
function Outputs({ value }: { value: RichTextDocument }) {
  return (
    <details open>
      <summary>Value</summary>
      <p>
        Text: <output data-lab-output="text">{serializeRichTextText(value)}</output>
      </p>
      <p>
        HTML: <output data-lab-output="html">{serializeRichTextHtml(value)}</output>
      </p>
      <pre data-lab-output="json">{JSON.stringify(value)}</pre>
    </details>
  );
}

/** Every piece of chrome around one editor, with its value shown below. */
export function FullEditor() {
  const [value, setValue] = useState(recipe);
  return (
    <>
      <RichTextEditor
        label="Recipe"
        description="Type / for blocks, select text for the floating toolbar, drag a block by its grip (a line marks where it lands; a drag the document changes under drops nothing) or press Alt+Shift+Up or Down to move it."
        data-lab-editor="full"
        value={value}
        onChange={setValue}
        placeholder="Write the recipe…"
        toolbar={
          <FormatToolbar>
            <InsertMenuButton items={templates} />
          </FormatToolbar>
        }
      >
        <SelectionToolbar />
        <InsertMenu items={templates} />
        <BlockHandle />
      </RichTextEditor>
      <Outputs value={value} />
    </>
  );
}

/**
 * An editor whose host moves and narrows from buttons that leave focus in the document, so the
 * floating toolbar has to follow its selection without an edit.
 */
export function ShiftingEditor() {
  const [isLowered, setLowered] = useState(false);
  const [isNarrow, setNarrow] = useState(false);
  return (
    <>
      <Button size="sm" preventFocusOnPress onPress={() => setLowered(!isLowered)}>
        {isLowered ? 'Raise' : 'Lower'}
      </Button>{' '}
      <Button size="sm" preventFocusOnPress onPress={() => setNarrow(!isNarrow)}>
        {isNarrow ? 'Widen' : 'Narrow'}
      </Button>
      <div style={{ paddingTop: isLowered ? 150 : 0, maxWidth: isNarrow ? 300 : 600 }}>
        <RichTextEditor
          label="Moving note"
          data-lab-editor="shifting"
          defaultValue={{
            type: 'doc',
            content: [
              paragraph(
                text(
                  'Select the last word, then lower or narrow the editor: the toolbar follows it.',
                ),
              ),
            ],
          }}
        >
          <SelectionToolbar aria-label="Moving note formatting" />
        </RichTextEditor>
      </div>
    </>
  );
}

/** Locks all chrome while retaining the document's slash query and selection. */
export function LockedChromeEditor() {
  const [isReadOnly, setReadOnly] = useState(false);
  const [value, setValue] = useState<RichTextDocument>({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: '/head' }] }],
  });
  return (
    <>
      <Button onPress={() => setReadOnly(!isReadOnly)}>
        {isReadOnly ? 'Enable editing' : 'Make read-only'}
      </Button>
      <RichTextEditor
        label="Lockable note"
        value={value}
        onChange={setValue}
        isReadOnly={isReadOnly}
        toolbar={
          <FormatToolbar>
            <InsertMenuButton />
          </FormatToolbar>
        }
        data-lab-editor="lockable"
      >
        <InsertMenu />
        <SelectionToolbar />
        <BlockHandle />
      </RichTextEditor>
    </>
  );
}

/** The block type select with glyphs and plain names, in place of the default previews. */
export function PlainLabelsEditor() {
  return (
    <RichTextEditor
      label="Plain block types"
      defaultValue={shortNote}
      data-lab-editor="plain-labels"
      toolbar={<FormatToolbar blockTypeLabels="plain" />}
    />
  );
}

/** Short steps to move around; the last ones wrap and scroll in a narrow editor. */
const recipeSteps: RichTextDocument = {
  type: 'doc',
  content: [
    paragraph(text('Wash the plums.')),
    paragraph(text('Halve them and take out the stones.')),
    paragraph(text('Bake for 20 minutes.')),
    paragraph(text('Let them cool on a rack before you spoon the crumble over the top.')),
    paragraph(text('Serve warm with cream.')),
  ],
};

const handleChoices = [
  { name: 'grip-menu', label: 'Grip and menu', grip: true, menu: true },
  { name: 'grip', label: 'Grip only', grip: true, menu: false },
  { name: 'menu', label: 'Menu only', grip: false, menu: true },
  { name: 'neither', label: 'Neither control', grip: false, menu: false },
] as const;

/**
 * The block handle's controls side by side in narrow editors that scroll, each with a gutter as
 * wide as its controls, and an editor that leaves the handle out.
 */
export function BlockHandleChoices() {
  return (
    <div
      style={{
        display: 'grid',
        gap: 12,
        gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
      }}
    >
      <style>
        {'[data-lab-editor^="handle-"] .ui-rich-text-editor__surface { max-height: 140px; }'}
      </style>
      {handleChoices.map(({ name, label, grip, menu }) => (
        <RichTextEditor
          key={name}
          label={label}
          defaultValue={recipeSteps}
          data-lab-editor={`handle-${name}`}
        >
          <BlockHandle grip={grip} menu={menu} />
        </RichTextEditor>
      ))}
      <RichTextEditor
        label="No block handle"
        description="Alt+Shift+Up and Down still move a block."
        defaultValue={recipeSteps}
        data-lab-editor="handle-none"
      />
    </div>
  );
}

const noteSchema = createRichTextSchema({
  nodes: {
    doc: { content: 'block+', attrs: { edition: { default: 1 } } },
    codeBlock: null,
    callout: {
      group: 'block',
      content: 'paragraph+',
      defining: true,
      parseDOM: [{ tag: 'aside' }],
      toDOM: () => ['aside', { 'data-callout': 'true' }, 0],
    },
  },
  marks: {
    highlight: {
      parseDOM: [{ tag: 'mark' }],
      toDOM: () => ['mark', 0],
    },
  },
});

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

/** A replacement task renderer shared by the editable document and its HTML output. */
export function CustomTaskEditor() {
  const [value, setValue] = useState<RichTextDocument>({
    type: 'doc',
    content: [
      {
        type: 'taskList',
        content: [
          {
            type: 'taskItem',
            attrs: { checked: false },
            content: [paragraph(text('Wash the fruit'))],
          },
        ],
      },
    ],
  });
  return (
    <>
      <RichTextEditor
        label="Custom tasks"
        data-lab-editor="custom-tasks"
        schema={customTaskSchema}
        value={value}
        onChange={setValue}
      />
      <p>
        HTML:{' '}
        <output data-lab-output="custom-task-html">
          {serializeRichTextHtml(value, { schema: customTaskSchema })}
        </output>
      </p>
    </>
  );
}

const calloutItem: InsertMenuItem = {
  id: 'callout',
  label: 'Callout',
  description: 'A boxed note',
  keywords: ['note', 'aside'],
  command: { type: 'toggle-wrap', node: 'callout' },
};

/** A caller's own toolbar button, driven by the editor's controller. */
function HighlightButton() {
  const controller = useRichTextController();
  const command = { type: 'toggle-mark', mark: 'highlight' } as const;
  return (
    <Button
      icon={StarGlyph}
      label="Highlight"
      size="sm"
      isSelected={controller.isActive(command)}
      isDisabled={!controller.can(command)}
      preventFocusOnPress
      onPress={() => controller.run(command)}
    />
  );
}

const calloutDocument: RichTextDocument = {
  type: 'doc',
  attrs: { edition: 1 },
  content: [
    paragraph(text('Bring a '), text('basket', [{ type: 'highlight' }]), text(' to the market.')),
    { type: 'callout', content: [paragraph(text('The stalls open at nine.'))] },
  ],
};

/**
 * A schema with a callout block, a highlight mark and an `edition` on the document, and without
 * code blocks. Next edition replaces the document with the next edition number, which later edits
 * keep.
 */
export function CustomSchemaEditor() {
  const [value, setValue] = useState(calloutDocument);
  const edition = Number(value.attrs?.edition ?? 1);
  return (
    <>
      <RichTextEditor
        label="Market note"
        data-lab-editor="custom"
        schema={noteSchema}
        value={value}
        onChange={setValue}
        toolbar={
          <FormatToolbar>
            <HighlightButton />
            <InsertMenuButton items={[calloutItem]} />
          </FormatToolbar>
        }
      >
        <InsertMenu items={[calloutItem]} />
      </RichTextEditor>
      <Button size="sm" onPress={() => setValue({ ...value, attrs: { edition: edition + 1 } })}>
        Next edition
      </Button>
      <p>
        Edition: <output data-lab-output="custom-edition">{edition}</output>
      </p>
      <p>
        HTML:{' '}
        <output data-lab-output="custom-html">
          {serializeRichTextHtml(value, { schema: noteSchema })}
        </output>
      </p>
    </>
  );
}

/** A value the page owns: it can be replaced from outside, and the editor reports each edit. */
export function ControlledEditor() {
  const [value, setValue] = useState(shortNote);
  const [changes, setChanges] = useState(0);
  const [committed, setCommitted] = useState(shortNote);
  return (
    <>
      <RichTextEditor
        label="Reminder"
        labelLayout="label-colon-control"
        showRestoreButton
        data-lab-editor="controlled"
        value={value}
        committedValue={committed}
        onCommit={setCommitted}
        onChange={(next) => {
          setValue(next);
          setChanges((count) => count + 1);
        }}
        toolbar={<FormatToolbar />}
      />
      <Button size="sm" onPress={() => setValue(recipe)}>
        Load the recipe
      </Button>
      <p>
        Changes: <output data-lab-output="changes">{changes}</output>
      </p>
    </>
  );
}

/**
 * A named editor in a form: Submit shows the JSON the form sends and counts the submits, Reset
 * puts the note back. Applying a link from the toolbar submits nothing.
 */
export function FormEditor() {
  const formRef = useRef<HTMLFormElement>(null);
  const [value, setValue] = useState(shortNote);
  const [extra, setExtra] = useState<RichTextDocument>(() => ({
    type: 'doc',
    content: [paragraph(text('Bring a basket.'))],
  }));
  const [snapshot, setSnapshot] = useState('');
  const [submitted, setSubmitted] = useState('none');
  const [submits, setSubmits] = useState(0);
  useLayoutEffect(() => {
    const form = formRef.current;
    // Read the native form at this commit, before returning to the browser.
    if (form) setSnapshot(JSON.stringify(new FormData(form).getAll('notes')));
  }, [extra, value]);
  return (
    <>
      <form
        id="rich-text-form"
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(String(new FormData(event.currentTarget).get('notes')));
          setSubmits((count) => count + 1);
        }}
      >
        <RichTextEditor
          label="Notes"
          name="notes"
          defaultValue={shortNote}
          value={value}
          onChange={setValue}
          data-lab-editor="form"
          toolbar={<FormatToolbar />}
        />
        <input name="notes" type="hidden" value="revision note" />
        <button type="submit">Submit</button> <button type="reset">Reset</button>
        <button
          type="button"
          onClick={() => {
            setValue({ type: 'doc', content: [paragraph(text('Pick the plums on Saturday.'))] });
            setExtra({ type: 'doc', content: [paragraph(text('Bring two baskets.'))] });
          }}
        >
          Replace both notes
        </button>
        <p>
          Submitted: <output data-lab-output="form">{submitted}</output>
        </p>
        <p>
          Submits: <output data-lab-output="form-submits">{submits}</output>
        </p>
        <p>
          Form values after the latest edit:{' '}
          <output data-lab-output="form-snapshot">{snapshot}</output>
        </p>
      </form>
      <RichTextEditor
        label="Extra note"
        name="notes"
        form="rich-text-form"
        value={extra}
        onChange={setExtra}
      />
    </>
  );
}

/**
 * A required editor in a form that validates at once: blank lines, empty lists and quotes leave it
 * empty and the submit blocked; any text, or a divider, fills it.
 */
export function RequiredEditor() {
  const [submits, setSubmits] = useState(0);
  return (
    <Form
      aria-label="Required note"
      validationMode="immediate"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmits((count) => count + 1);
      }}
    >
      <RichTextEditor
        label="Summary"
        isRequired
        data-lab-editor="required"
        toolbar={<FormatToolbar />}
      />
      <button type="submit">Send</button>
      <p>
        Sent: <output data-lab-output="required-submits">{submits}</output>
      </p>
    </Form>
  );
}

const longLine =
  'Rows of plums, figs and quinces ripen in turn along the orchard wall, one week apart. ';
/** Notes some rows carry, which the host's check below reports. */
const rowNotes = new Map<number, string>([
  [120, ' Blight on the plums.'],
  [481, ' Blight on the figs.'],
  [482, ' Blight spreading to the quinces.'],
  [750, ' Frost expected.'],
  [990, ' Frost expected.'],
]);

/** A thousand paragraphs of about 200 characters each, a few with notes. */
const longDocument: RichTextDocument = {
  type: 'doc',
  content: Array.from({ length: 1000 }, (_, index) =>
    paragraph(
      text(`${index + 1}. ${longLine.repeat(3).slice(0, 195)}${rowNotes.get(index + 1) ?? ''}`),
    ),
  ),
};

/**
 * The host's own check, not the editor's: a block mentioning blight is an error, frost a warning.
 * Runs of neighbouring blocks with the same finding form one marker.
 */
function checkOrchardLog(value: RichTextDocument): RichTextBlockMarker[] {
  const markers: RichTextBlockMarker[] = [];
  (value.content ?? []).forEach((block, index) => {
    const words = serializeRichTextText({ type: 'doc', content: [block] });
    const finding = /blight/i.test(words)
      ? { severity: 'error' as const, message: 'Blight reported: inspect this row.' }
      : /frost/i.test(words)
        ? { severity: 'warning' as const, message: 'Frost expected: cover this row.' }
        : null;
    if (!finding) return;
    const previous = markers.at(-1);
    if (
      previous?.severity === finding.severity &&
      (previous.endBlock ?? previous.block) === index - 1
    ) {
      previous.endBlock = index;
    } else markers.push({ block: index, ...finding });
  });
  return markers;
}

/** How many top-level blocks of `next` are the very objects of `previous`. */
function countKeptBlocks(previous: RichTextDocument, next: RichTextDocument): number {
  const before = new Set(previous.content);
  return (next.content ?? []).filter((block) => before.has(block)).length;
}

/**
 * A long document in a bounded, scrolling editor, whose changes report how many blocks they kept
 * from the previous value, with the host's findings marked on the blocks and the scroll track.
 */
export function LongDocumentEditor() {
  const [value, setValue] = useState(longDocument);
  const [kept, setKept] = useState<string>('none yet');
  const markers = useMemo(() => checkOrchardLog(value), [value]);
  return (
    <>
      <style>
        {'[data-lab-editor="long"] .ui-rich-text-editor__surface { max-height: 360px; }'}
      </style>
      <RichTextEditor
        label="Orchard log"
        showRestoreButton
        data-lab-editor="long"
        description="The host flags rows mentioning blight (error) or frost (warning)."
        toolbar={<FormatToolbar />}
        blockMarkers={markers}
        value={value}
        onChange={(next) => {
          setKept(`${countKeptBlocks(value, next)} of ${next.content?.length ?? 0}`);
          setValue(next);
        }}
      />
      <p>
        Blocks kept by the last change: <output data-lab-output="kept">{kept}</output>
      </p>
    </>
  );
}
