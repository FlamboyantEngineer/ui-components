// References drawn as ordinary links in running text (variant link): several in one paragraph, some
// wrapping across lines, alone and in Chat messages in Markdown and plain text.

import { type ChatPart, ChatParts, type ChatTextFormat } from '../../src/components/chat/index.js';
import {
  MessageReference,
  type MessageReferenceResolver,
} from '../../src/components/message-composer/index.js';
import { ImageGlyph } from '../../src/core/glyphs.js';
import { LabSection } from './chrome/index.js';
import { diagramEditorGlyph, textEditorGlyph } from './reference-editor-glyphs.js';

const linksOf = (id: string) => [
  { label: 'Open in diagram editor', icon: diagramEditorGlyph, href: `#${id}/diagram` },
  { label: 'Open in text editor', icon: textEditorGlyph, href: `#${id}/text` },
  { label: 'Open in image view', icon: ImageGlyph, href: `#${id}/image` },
];

/** The sample records and the names that make some of them wrap in a narrow column. */
const names = new Map([
  ['SKETCH-3', 'Garden layout for the north bed and the path beside it'],
  ['PLAN-7', 'Day plan'],
  ['NOTE-12', 'Packing list for the long weekend away'],
  ['TRIP-4', 'Lisbon weekend'],
]);

const getLinkReference: MessageReferenceResolver = ({ id }) => ({
  name: names.get(id),
  variant: 'link',
  href: `#${id}`,
  links: linksOf(id),
  linksMenuLabel: 'Open in…',
});

function Reference({ id }: { id: string }) {
  return <MessageReference label={id} {...getLinkReference({ id, label: id })} />;
}

const chatText =
  'Compare SKETCH-3 with **PLAN-7** and NOTE-12 before the review, then copy the changes into TRIP-4 so everyone sees the same version tomorrow.';

function chatPart(format: ChatTextFormat): ChatPart[] {
  const text = format === 'markdown' ? chatText : chatText.replaceAll('**', '');
  return [
    {
      type: 'text',
      id: format,
      format,
      text,
      tokens: [...names.keys()].map((label) => {
        const start = text.indexOf(label);
        return { start, end: start + label.length, kind: 'reference', id: label, label };
      }),
    },
  ];
}

/** Link references among the words of a paragraph and of Chat messages, in a narrow column. */
export function ReferenceLinkTextSection() {
  return (
    <LabSection
      title="References as links"
      description="variant link draws a reference as an ordinary link in the text: no box, chevron or icons, so it wraps across lines, sits on the baseline and selects and copies like the words around it. A click, Enter or a right-click anywhere on it opens the same Open in… menu of its links; dragging across it selects text and opens nothing. Below the paragraph, the same references in Chat messages in Markdown and in plain text."
    >
      <div data-lab-demo="reference-link-text" style={{ display: 'grid', gap: 12, maxWidth: 300 }}>
        <p data-lab-paragraph="" style={{ margin: 0 }}>
          Compare <Reference id="SKETCH-3" /> with <Reference id="PLAN-7" /> and{' '}
          <Reference id="NOTE-12" /> before the review, then copy the changes into{' '}
          <Reference id="TRIP-4" /> so everyone sees the same version tomorrow.
        </p>
        <ChatParts parts={chatPart('markdown')} getReference={getLinkReference} />
        <ChatParts parts={chatPart('plain')} getReference={getLinkReference} />
      </div>
    </LabSection>
  );
}
