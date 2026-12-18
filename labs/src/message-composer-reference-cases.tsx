// The rich composer's record references: chips the "+" menu inserts, drawn from the host's lookup,
// kept in the stored draft and through a rejected send, and sent as reference tokens.

import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { ChatParts } from '../../src/components/chat/index.js';
import {
  ChatMessage,
  ChatTranscript,
} from '../../src/components/chat-transcript/chat-transcript.js';
import { Checkbox } from '../../src/components/checkbox/checkbox.js';
import {
  MessageComposerMenuButton,
  MessageReference,
  type MessageReferenceResolver,
  type MessageReferenceVariant,
} from '../../src/components/message-composer/index.js';
import {
  type MessageComposerMessage,
  RichMessageComposer,
} from '../../src/components/message-composer/rich/index.js';
import { ImageGlyph } from '../../src/core/glyphs.js';
import { LabSection } from './chrome/index.js';
import { SentMessage } from './message-composer-rich-cases.js';
import { diagramEditorGlyph, textEditorGlyph } from './reference-editor-glyphs.js';
import { getLabReference, labRecords, referenceMenuItems } from './reference-samples.js';
import { requireDefined } from './require-defined.js';

const [trip, note] = labRecords;

const draftText = 'Please review TRIP-4 and NOTE-12 first';

/** A draft with two references among the words, as the host might store or restore it. */
const referenceDraft: MessageComposerMessage = {
  text: draftText,
  tokens: [requireDefined(trip), requireDefined(note)].map((record) => {
    const start = draftText.indexOf(record.label);
    return {
      start,
      end: start + record.label.length,
      kind: 'reference',
      id: record.id,
      label: record.label,
      recordType: record.recordType,
    };
  }),
};

const referenceMenu = (
  <MessageComposerMenuButton
    sections={[{ id: 'references', title: 'References', items: referenceMenuItems }]}
  />
);

/**
 * References in the rich composer: the draft starts with two chips, the "+" menu inserts more
 * (one missing, one restricted), sent messages show them as chips again, a rejected send keeps
 * them, and remounting reads them back from the stored draft.
 */
function ReferenceComposer() {
  const [sent, setSent] = useState<MessageComposerMessage[]>([]);
  const [rejects, setRejects] = useState(false);
  const [mount, setMount] = useState(0);
  const [error, setError] = useState('');
  const submit = (message: MessageComposerMessage) => {
    if (rejects) return Promise.reject(new Error('The host refused the message.'));
    setError('');
    setSent((list) => [...list, message]);
    return undefined;
  };
  return (
    <>
      <div style={{ height: 220 }}>
        <ChatTranscript aria-label="Messages with references" emptyState="Nothing sent yet.">
          {sent.map((message, index) => (
            <ChatMessage key={index} origin="sent" data-lab-sent={index + 1}>
              <ChatParts
                parts={[{ type: 'text', text: message.text, tokens: message.tokens }]}
                getReference={getLabReference}
              />
              <SentMessage message={{ text: '', tokens: message.tokens }} />
            </ChatMessage>
          ))}
        </ChatTranscript>
      </div>
      <RichMessageComposer
        key={mount}
        aria-label="Message with references"
        placeholder="Add references from the + menu"
        defaultValue={referenceDraft}
        persistKey="message-composer-lab:references"
        startControls={referenceMenu}
        getReference={getLabReference}
        onSubmit={submit}
        onSubmitError={(reason) => setError(String(reason))}
        data-lab-composer="references"
      />
      <Checkbox isSelected={rejects} onChange={setRejects}>
        Reject sends
      </Checkbox>{' '}
      <Button size="sm" variant="secondary" onPress={() => setMount((value) => value + 1)}>
        Remount the composer
      </Button>
      <p role="status">{error}</p>
    </>
  );
}

export function ReferenceComposerSection() {
  return (
    <LabSection
      title="Record references"
      description="References to records as chips: the draft starts with two, the + menu inserts more (a missing and a restricted record among them), and Backspace or the chip's remove button takes one out. The chips' names, links and previews come from the host's getReference lookup by id. Sent messages show the chips again, Reject sends keeps the draft and its chips after Send, and Remount reads them back from the stored draft."
    >
      <ReferenceComposer />
    </LabSection>
  );
}

const planText = 'Start from PLAN-7 before lunch';
const planStart = planText.indexOf('PLAN-7');
const plan = requireDefined(labRecords.find((record) => record.label === 'PLAN-7'));

const editorLinks = [
  { label: 'Open in diagram editor', icon: diagramEditorGlyph, href: '#sketch-3/diagram' },
  { label: 'Open in text editor', icon: textEditorGlyph, href: '#sketch-3/text' },
];

const flowLinks = (id: string) => [
  { label: 'Open in diagram editor', icon: diagramEditorGlyph, href: `#${id}/diagram` },
  { label: 'Open in text editor', icon: textEditorGlyph, href: `#${id}/text` },
  { label: 'Open in image view', icon: ImageGlyph, href: `#${id}/image` },
];

const flowLabels = ['SKETCH-3', 'PLAN-7', 'NOTE-12', 'TRIP-4'] as const;
const flowText =
  'Compare SKETCH-3 with PLAN-7 and NOTE-12 before the review, then copy the changes into TRIP-4 so the whole team sees the same version tomorrow morning.';

const getFlowReference: MessageReferenceResolver = (reference) => ({
  isLabelLink: false,
  href: `#${reference.id}`,
  links: flowLinks(reference.id),
});

interface FlowOptions {
  variant?: MessageReferenceVariant | undefined;
  linksMenuLabel?: string | undefined;
}

function FlowParagraph({ variant, linksMenuLabel }: FlowOptions) {
  const chip = (label: string) => (
    <MessageReference
      label={label}
      isLabelLink={false}
      links={flowLinks(label)}
      variant={variant}
      linksMenuLabel={linksMenuLabel}
    />
  );
  return (
    <p style={{ margin: 0 }}>
      Compare {chip('SKETCH-3')} with {chip('PLAN-7')} and {chip('NOTE-12')} before the review, then
      copy the changes into {chip('TRIP-4')} so the whole team sees the same version tomorrow
      morning.
    </p>
  );
}

const flowCases: readonly (FlowOptions & { title: string })[] = [
  { title: 'Chips with icon links' },
  { title: 'Inline, no box (variant inline)', variant: 'inline' },
  { title: 'Links in a menu (linksMenuLabel "Open in…")', linksMenuLabel: 'Open in…' },
  {
    title: 'Inline, links in a menu (linksMenuLabel "View in…")',
    variant: 'inline',
    linksMenuLabel: 'View in…',
  },
];

/** Reference chips with three icon links each, in a narrow column of running text. */
export function ReferenceTextFlowSection() {
  return (
    <LabSection
      title="References in running text"
      description="A reference sits in a line of text like a word, wrapping to the next line as a whole, with the line spacing unchanged: as a chip, inline without a box (variant inline), and with its icon links in a menu named by the host (linksMenuLabel), which also opens as the reference's context menu. Last, the chips in a Chat message with reference tokens."
    >
      <div data-lab-demo="reference-flow" style={{ display: 'grid', gap: 12, maxWidth: 360 }}>
        {flowCases.map(({ title, ...options }) => (
          <div key={title} style={{ display: 'grid', gap: 4 }}>
            <strong style={{ fontSize: '0.875em' }}>{title}</strong>
            <FlowParagraph {...options} />
          </div>
        ))}
        <ChatParts
          parts={[
            {
              type: 'text',
              text: flowText,
              tokens: flowLabels.map((label) => {
                const start = flowText.indexOf(label);
                return { start, end: start + label.length, kind: 'reference', id: label, label };
              }),
            },
          ]}
          getReference={getFlowReference}
        />
      </div>
    </LabSection>
  );
}

export function ReferenceLinksSection() {
  return (
    <LabSection
      title="Reference icon links"
      description="A record that opens in several editors shows one icon link per editor after its label, with the host's own glyph and a tooltip that names it. The label links to the record too, unless the host turns that off (isLabelLink false) so only the icons link. The same chips show in a Chat message, from the host's getReference lookup."
    >
      <div data-lab-demo="reference-links" style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
        <p style={{ margin: 0 }}>
          Label and icons link:{' '}
          <MessageReference
            label="SKETCH-3"
            name="Garden layout"
            href="#sketch-3"
            links={editorLinks}
            description="Sketch"
          />
        </p>
        <p style={{ margin: 0 }}>
          Only the icons link: <MessageReference {...getLabReference(plan)} label="PLAN-7" />
        </p>
        <p style={{ margin: 0 }}>
          Icons open a new tab:{' '}
          <MessageReference
            label="SKETCH-3"
            isLabelLink={false}
            links={editorLinks.map((link) => ({ ...link, isExternal: true }))}
          />
        </p>
        <ChatParts
          parts={[
            {
              type: 'text',
              text: planText,
              tokens: [
                {
                  start: planStart,
                  end: planStart + plan.label.length,
                  kind: 'reference',
                  id: plan.id,
                  label: plan.label,
                  recordType: plan.recordType,
                },
              ],
            },
          ]}
          getReference={getLabReference}
        />
      </div>
    </LabSection>
  );
}
