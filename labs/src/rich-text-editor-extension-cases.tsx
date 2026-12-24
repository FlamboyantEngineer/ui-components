import type { NodeViewComponentProps } from '@handlewithcare/react-prosemirror';
import { inputRules, wrappingInputRule } from 'prosemirror-inputrules';
import { Plugin } from 'prosemirror-state';
import { useState } from 'react';

import {
  createRichTextSchema,
  type RichTextDocument,
  RichTextEditor,
  type RichTextExtension,
  serializeRichTextHtml,
  serializeRichTextText,
} from '../../src/components/rich-text-editor/index.js';
import { LabReadout } from './lab-output.js';

/** Renders a tip as a labelled aside around its editable content. */
function TipView({ children, nodeProps, ref, ...props }: NodeViewComponentProps) {
  const { contentDOMRef } = nodeProps;
  return (
    <aside {...props} ref={ref} aria-label="Tip" data-lab-tip="">
      <div ref={contentDOMRef}>{children}</div>
    </aside>
  );
}

/**
 * One feature as an extension: a `tip` block placed after paragraphs, its view, an input rule
 * that wraps a paragraph started with `!! ` and a plugin that marks the editor as extended.
 */
const tipExtension: RichTextExtension = {
  name: 'tip',
  requires: ['base'],
  nodes: [
    {
      name: 'tip',
      order: 15,
      spec: {
        group: 'block',
        content: 'paragraph+',
        defining: true,
        parseDOM: [{ tag: 'aside[data-tip]' }],
        toDOM: () => ['aside', { 'data-tip': 'true' }, 0],
      },
    },
  ],
  nodeViews: { tip: TipView },
  plugins: [
    {
      name: 'tip-input',
      priority: 400,
      build: (_context, schema) => {
        const tip = schema.nodes['tip'];
        return tip ? [inputRules({ rules: [wrappingInputRule(/^!!\s$/, tip)] })] : [];
      },
    },
    {
      name: 'tip-marker',
      priority: 900,
      build: () => [new Plugin({ props: { attributes: { 'data-lab-extended': 'tip' } } })],
    },
  ],
};

const tipSchema = createRichTextSchema({ extensions: [tipExtension] });

const tipDocument: RichTextDocument = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Pick pears that give a little.' }] },
    {
      type: 'tip',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Ripen them in a bag.' }] }],
    },
  ],
};

/** A schema assembled from the built-in extensions and a caller's tip extension. */
export function ExtensionEditor() {
  const [value, setValue] = useState(tipDocument);
  return (
    <>
      <RichTextEditor
        label="Pear notes"
        data-lab-editor="extension"
        schema={tipSchema}
        value={value}
        onChange={setValue}
      />
      <LabReadout
        name="extension-html"
        label="HTML"
        value={serializeRichTextHtml(value, { schema: tipSchema })}
      />
    </>
  );
}

const exportSchema = createRichTextSchema({
  nodes: { hardBreak: { inline: true, group: 'inline', toDOM: () => ['BR'] } },
  extensions: [
    {
      name: 'sample',
      marks: [{ name: 'sample', order: 0, spec: { spanning: false, toDOM: () => ['samp', 0] } }],
    },
  ],
});

const exportDocument: RichTextDocument = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'pear ', marks: [{ type: 'sample' }] },
        { type: 'text', text: 'fig', marks: [{ type: 'sample' }, { type: 'bold' }] },
        { type: 'hardBreak' },
        { type: 'text', text: 'Ready to serve.' },
      ],
    },
  ],
};

/** HTML export from a schema with a custom break and a non-spanning mark. */
export function ExtensionExport() {
  return (
    <pre data-lab-output="extension-export">
      {serializeRichTextHtml(exportDocument, { schema: exportSchema })}
    </pre>
  );
}

const punctuationSchema = createRichTextSchema({
  extensions: [
    {
      name: 'punctuation',
      plugins: [
        {
          name: 'punctuation',
          priority: 900,
          build: () => [
            new Plugin({
              filterTransaction: (tr) => !tr.doc.textContent.includes('X'),
              appendTransaction: (transactions, _before, state) => {
                const { $from } = state.selection;
                if (
                  !transactions.some((tr) => tr.docChanged) ||
                  !$from.parent.textBetween(0, $from.parentOffset).endsWith('a')
                )
                  return null;
                return state.tr.insertText('!');
              },
            }),
          ],
        },
      ],
    },
  ],
});

export function FilteredEditor() {
  const [value, setValue] = useState<RichTextDocument>({
    type: 'doc',
    content: [{ type: 'paragraph' }],
  });
  return (
    <>
      <RichTextEditor
        label="Filtered text"
        schema={punctuationSchema}
        value={value}
        onChange={setValue}
      />
      <p>
        Last reported text <output>{serializeRichTextText(value) || '(empty)'}</output>
      </p>
    </>
  );
}
