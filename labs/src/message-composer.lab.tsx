import { Activity, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  ChatMessage,
  ChatTranscript,
} from '../../src/components/chat-transcript/chat-transcript.js';
import {
  type Completion,
  createTriggerCompletions,
} from '../../src/components/completion-list/completion-list.js';
import {
  MessageComposer,
  MessageComposerAttachButton,
  MessageComposerEmojiButton,
  MessageComposerMenuButton,
  type MessageComposerMenuSection,
  MessageComposerSelect,
  MessageComposerToggle,
} from '../../src/components/message-composer/index.js';
import { UserIdentity } from '../../src/components/user-identity/user-identity.js';
import { ListTaskGlyph } from '../../src/core/glyphs.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { LabReadout } from './lab-output.js';
import { ComposerControlsSection, labApprovalModes } from './message-composer-controls-cases.js';
import { ComposerHandleSections } from './message-composer-handle-cases.js';
import { ReferenceLinkTextSection } from './message-composer-link-reference-cases.js';
import { ComposerMenuSection, createLabComposerMenu } from './message-composer-menu-cases.js';
import { RangeComposerSections } from './message-composer-range-cases.js';
import {
  ReferenceComposerSection,
  ReferenceLinksSection,
  ReferenceTextFlowSection,
} from './message-composer-reference-cases.js';
import {
  AttachmentChip,
  ComposerBanner,
  RichComposerSections,
} from './message-composer-rich-cases.js';
import { ComposerShortcutSection } from './message-composer-shortcut-cases.js';
import { TeamChatSection } from './message-composer-team-cases.js';
import { ComposerWebLinksSection } from './message-composer-web-link-cases.js';
import { WorkspaceComposerSection } from './message-composer-workspace-cases.js';

const states = [
  'empty',
  'draft',
  'draft only',
  'pending',
  'stoppable',
  'disabled',
  'editing',
] as const;
const parts = ['text only', 'attachments and tools', 'menu and tools'] as const;

const matrixMenu = createLabComposerMenu({ isPlanning: false, onPlanningChange: () => undefined });

const people: Completion[] = [
  { label: 'Maria Santos', description: 'Design', insertText: '@Maria ', kind: 'person' },
  { label: 'Jon Berg', description: 'Field research', insertText: '@Jon ', kind: 'person' },
  { label: 'Lena Ortiz', description: 'Quality', insertText: '@Lena ', kind: 'person' },
];

const mentions = createTriggerCompletions([
  {
    character: '@',
    getCompletions: (query) =>
      people.filter(({ label }) => label.toLowerCase().includes(query.toLowerCase())),
  },
]);

function StateSample({
  state,
  part,
}: {
  state: (typeof states)[number];
  part: (typeof parts)[number];
}) {
  const withParts = part === 'attachments and tools';
  const withMenu = part === 'menu and tools';
  const isEditing = state === 'editing';
  return (
    <MessageComposer
      aria-label={`Message (${state}, ${part})`}
      placeholder="Write a message"
      defaultValue={state === 'empty' ? '' : 'Can we move the review to Friday?'}
      editValue={isEditing ? 'The review is on Thursday.' : undefined}
      isPending={state === 'pending' || state === 'stoppable'}
      onStop={state === 'stoppable' ? () => undefined : undefined}
      isDisabled={state === 'disabled'}
      banner={
        isEditing ? (
          <ComposerBanner>Editing your message</ComposerBanner>
        ) : withParts ? (
          <ComposerBanner>Replying to Maria Santos</ComposerBanner>
        ) : undefined
      }
      attachments={withParts ? <AttachmentChip name="Report.pdf" /> : undefined}
      onAttach={withParts || withMenu ? () => undefined : undefined}
      startControls={
        withParts || withMenu ? (
          <>
            {withMenu ? (
              <MessageComposerMenuButton {...matrixMenu} />
            ) : (
              <MessageComposerAttachButton />
            )}
            <MessageComposerEmojiButton />
          </>
        ) : undefined
      }
      endControls={
        withMenu ? (
          <>
            <MessageComposerSelect label="Approval" options={labApprovalModes} />
            <MessageComposerToggle label="Plan" icon={ListTaskGlyph} defaultSelected />
          </>
        ) : withParts ? (
          <Button size="sm" variant="ghost">
            Tone
          </Button>
        ) : undefined
      }
      onCancel={() => undefined}
      onSubmit={state === 'draft only' ? undefined : () => undefined}
    />
  );
}

/** Sends into the log below, with mentions, attached files, emoji and a Ctrl+Enter option. */
function Composing() {
  const [sent, setSent] = useState<Array<{ id: number; text: string; files: string[] }>>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [modifier, setModifier] = useState(false);
  return (
    <>
      <div style={{ height: 200 }}>
        <ChatTranscript aria-label="Sent messages" emptyState="Nothing sent yet.">
          {sent.map((message) => (
            <ChatMessage key={message.id} origin="sent" data-lab-sent={message.id}>
              {message.text}
              {message.files.length > 0 ? ` (${message.files.join(', ')})` : null}
            </ChatMessage>
          ))}
        </ChatTranscript>
      </div>
      <MessageComposer
        placeholder="Write a message, @ to mention"
        shortcuts={modifier ? { send: 'Ctrl+Enter' } : undefined}
        completions={mentions}
        renderCompletion={(person) => (
          <UserIdentity name={person.label} description={person.description} size="sm" />
        )}
        allowsEmptySubmit={files.length > 0}
        attachments={
          files.length > 0
            ? files.map((name) => (
                <AttachmentChip
                  key={name}
                  name={name}
                  onRemove={() => setFiles((list) => list.filter((file) => file !== name))}
                />
              ))
            : undefined
        }
        onAttach={(added) => setFiles((list) => [...list, ...added.map((file) => file.name)])}
        startControls={
          <>
            <MessageComposerAttachButton />
            <MessageComposerEmojiButton />
          </>
        }
        endControls={
          <Button size="sm" variant="ghost" onPress={() => setModifier((value) => !value)}>
            {modifier ? 'Send with Ctrl+Enter' : 'Send with Enter'}
          </Button>
        }
        onSubmit={(text) => {
          setSent((list) => [...list, { id: list.length + 1, text, files }]);
          setFiles([]);
        }}
        data-lab-composer="live"
      />
    </>
  );
}

/** A reply that streams after each message; Stop ends it early. */
function Replying() {
  const [isPending, setIsPending] = useState(false);
  const [stops, setStops] = useState(0);
  return (
    <>
      <MessageComposer
        aria-label="Question"
        isPending={isPending}
        onStop={() => {
          setIsPending(false);
          setStops((count) => count + 1);
        }}
        onSubmit={() => setIsPending(true)}
        data-lab-composer="reply"
      />
      <LabReadout name="stops" label="Stopped replies" value={stops} />
    </>
  );
}

/**
 * Sending while the reply runs queues the message, or sends it now with Ctrl+Enter; the button is
 * Stop only while empty.
 */
function Queueing() {
  const [isPending, setIsPending] = useState(false);
  const [queued, setQueued] = useState<string[]>([]);
  const [sentNow, setSentNow] = useState<string[]>([]);
  return (
    <>
      <MessageComposer
        aria-label="Follow-up"
        placeholder="Ask, then ask again while the reply runs"
        isPending={isPending}
        allowsPendingSubmit
        onStop={() => setIsPending(false)}
        onSubmit={(text) => {
          if (isPending) setQueued((list) => [...list, text]);
          else setIsPending(true);
        }}
        onSubmitNow={(text) => setSentNow((list) => [...list, text])}
        data-lab-composer="queue"
      />
      <p>
        Queued: <output data-lab-output="queued">{queued.join(' · ') || 'nothing'}</output>
        {' · '}
        Sent now: <output data-lab-output="sent-now">{sentNow.join(' · ') || 'nothing'}</output>
      </p>
    </>
  );
}

/** Recalls earlier prompts with the arrows, as an assistant chat does. */
function Recalling() {
  const [history, setHistory] = useState(['Summarize the field notes', 'List the open questions']);
  return (
    <MessageComposer
      aria-label="Prompt"
      placeholder="Ask, or press Up for an earlier prompt"
      history={history}
      onSubmit={(text) => setHistory((list) => [...list, text])}
      data-lab-composer="history"
    />
  );
}

/** A composer its host disables a second after a press, as a send in flight does. */
function DisabledWhilePicking() {
  const [isDisabled, setIsDisabled] = useState(false);
  const [attached, setAttached] = useState<string[]>([]);
  return (
    <div data-lab-case="disabled-while-picking">
      <p>
        <Button size="sm" onPress={() => window.setTimeout(() => setIsDisabled(true), 1000)}>
          Disable in a second
        </Button>{' '}
        <Button size="sm" onPress={() => setIsDisabled(false)}>
          Enable
        </Button>
      </p>
      <MessageComposer
        aria-label="Lockable message"
        attachments={attached.join(', ')}
        onAttach={(files) => setAttached(files.map((file) => file.name))}
        isDisabled={isDisabled}
        onSubmit={() => undefined}
        startControls={
          <>
            <MessageComposerAttachButton />
            <MessageComposerMenuButton {...matrixMenu} />
            <MessageComposerEmojiButton />
          </>
        }
      />
    </div>
  );
}

/** The chat's own sending options, which the composer puts behind a "+" button it adds. */
const sendingOptions: MessageComposerMenuSection[] = [
  {
    id: 'sending',
    title: 'Sending',
    items: [
      {
        id: 'sign',
        label: 'Add a signature',
        onAction: (composer) => composer.insertText(' — Sent from the lab'),
      },
    ],
  },
];

/** The composer's own menu sections, and a send the host fails, which it hears. */
function OwnMenuAndFailedSend() {
  const [error, setError] = useState('none');
  return (
    <div data-lab-demo="own-menu">
      <MessageComposer
        aria-label="Message with sending options"
        menuSections={sendingOptions}
        onSubmit={() => Promise.reject(new Error('The host refused the message.'))}
        onSubmitError={(reason) =>
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      />
      <LabReadout name="send error" label="Send error" value={error} />
    </div>
  );
}

function RetainedComposer() {
  const [isVisible, setVisible] = useState(true);
  const [accept, setAccept] = useState<(() => void) | null>(null);
  const [isControlled, setControlled] = useState(false);
  const [text, setText] = useState('Host draft');
  return (
    <div data-lab-demo="retained-draft">
      <Activity mode={isVisible ? 'visible' : 'hidden'}>
        <MessageComposer
          aria-label="Retained message"
          persistKey="lab:message:retained"
          defaultValue="Hello"
          value={isControlled ? text : undefined}
          onChange={isControlled ? setText : undefined}
          onSubmit={() =>
            new Promise<void>((resolve) => {
              setAccept(() => resolve);
            })
          }
        />
      </Activity>
      <Button onPress={() => setVisible(!isVisible)}>
        {isVisible ? 'Hide message' : 'Show message'}
      </Button>{' '}
      <Button
        isDisabled={!accept}
        onPress={() => {
          accept?.();
          setAccept(null);
        }}
      >
        Accept send
      </Button>{' '}
      <Button isDisabled={Boolean(accept)} onPress={() => setControlled(!isControlled)}>
        {isControlled ? 'Resume stored draft' : 'Use host draft'}
      </Button>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="States"
      description="Compare drafting, pending, disabled and editing states. In draft only mode the input stays editable and Send is unavailable until a submit handler is supplied."
    >
      <StateMatrix
        axes={{ state: states, part: parts }}
        render={({ state, part }) => <StateSample state={state} part={part} />}
      />
    </LabSection>
    <LabSection
      title="Composing"
      description="Enter sends and Shift+Enter breaks the line, even while @ mentions are shown. Enter chooses an open suggestion. With the option enabled, Ctrl+Enter sends and Enter breaks the line. Attach or drop files, paste them, or insert an emoji at the caret."
    >
      <Composing />
    </LabSection>
    <ComposerShortcutSection />
    <ComposerControlsSection />
    <ComposerMenuSection />
    <LabSection
      title="Stopping a reply"
      description="Sending starts a pending reply: the same button turns into Stop and keeps keyboard focus. With allowsPendingSubmit (the second composer), Enter still sends while the reply runs, for a host that queues the message, and Ctrl+Enter sends it now through onSubmitNow; the button is Send while there is text and Stop while there is none."
    >
      <Replying />
      <Queueing />
    </LabSection>
    <LabSection
      title="Disabled while picking"
      description="Press Disable in a second, then open the emoji picker or choose Attach files from the button or menu. Disabling closes the emoji picker and discards any pending file selection, even after you enable the composer again."
    >
      <DisabledWhilePicking />
    </LabSection>
    <LabSection
      title="Recalling earlier prompts"
      description="In an empty composer Up shows the newest earlier prompt and each further Up an older one; Down goes back, then empties the composer. Try Up, type x, erase it, then press Down. After the first edit the arrows move the caret, even when the text matches the recalled prompt again. During an input method composition the arrows and Escape stay the input method's."
    >
      <Recalling />
    </LabSection>
    <RichComposerSections />
    <ReferenceComposerSection />
    <ReferenceLinksSection />
    <ReferenceTextFlowSection />
    <ReferenceLinkTextSection />
    <ComposerWebLinksSection />
    <RangeComposerSections />
    <ComposerHandleSections />
    <TeamChatSection />
    <WorkspaceComposerSection />
    <LabSection
      title="Touch screens"
      description="On a touch screen (a coarse pointer) the on-screen keyboard's Enter breaks the line, so a message can hold several lines, and the send button sends; Ctrl+Enter still sends from a hardware keyboard. The send button's tooltip shows the chord in effect. Open this lab on a phone or tablet to try it."
    >
      <MessageComposer
        aria-label="Message on a touch screen"
        placeholder="Enter breaks the line on a touch screen"
        onSubmit={() => undefined}
        data-lab-composer="touch"
      />
    </LabSection>
    <LabSection
      title="Own menu and a failed send"
      description="With menuSections and no menu button among the controls, the composer adds a + button at the row's start offering them; Add a signature writes into the draft. Sending fails at the host: onSubmitError hears it and the draft stays."
    >
      <OwnMenuAndFailedSend />
    </LabSection>
    <LabSection
      title="Retained composer"
      description="Send a message, hide it and accept the send before or after reopening. A later edit survives. Switch between a controlled draft and the stored draft to check that each keeps its own text."
    >
      <RetainedComposer />
    </LabSection>
  </>,
);
