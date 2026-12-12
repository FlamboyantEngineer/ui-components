import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { CommentComposer } from '../../src/components/comment-composer/comment-composer.js';
import { createCommentMentions } from '../../src/components/comment-composer/rich/index.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import { LabSection } from './chrome/index.js';
import { sampleMentions } from './comment-mention-samples.js';
import { LabOutput } from './lab-output.js';

const outcomes = ['succeeds', 'fails'] as const;

const kitchenMentions = createCommentMentions({
  search: (query) =>
    Promise.resolve(
      [
        { id: '7', name: 'Ana' },
        { kind: 'group', id: '7', name: 'Bakers', count: 4 },
      ].filter(({ name }) => name.toLowerCase().startsWith(query.toLowerCase())),
    ),
});

function PendingDraft() {
  const [version, setVersion] = useState(0);
  const [accept, setAccept] = useState<(() => void) | null>(null);
  return (
    <div data-lab-demo="pending-draft">
      <CommentComposer
        key={version}
        label="Saved reply"
        persistKey="lab:pending-reply"
        onSubmit={() =>
          new Promise<void>((resolve) => {
            setAccept(() => resolve);
          })
        }
      />
      <Button size="sm" onPress={() => setVersion((current) => current + 1)}>
        Remount editor
      </Button>{' '}
      <Button
        size="sm"
        isDisabled={!accept}
        onPress={() => {
          accept?.();
          setAccept(null);
        }}
      >
        Accept reply
      </Button>
    </div>
  );
}

function MentionDrafts() {
  const [isKitchen, setKitchen] = useState(true);
  const [posted, setPosted] = useState('');
  return (
    <div data-lab-demo="mention-drafts">
      <Button size="sm" onPress={() => setKitchen((current) => !current)}>
        {isKitchen ? 'Switch to market' : 'Switch to kitchen'}
      </Button>
      <CommentComposer
        label={isKitchen ? 'Kitchen reply' : 'Market reply'}
        persistKey={isKitchen ? 'lab:kitchen' : 'lab:market'}
        mentions={isKitchen ? kitchenMentions : sampleMentions}
        onSubmit={setPosted}
      />
      <LabOutput name="mention-draft">{JSON.stringify(posted)}</LabOutput>
    </div>
  );
}

/** A draft the page owns: it replaces and resets the text, and its submits settle after a second. */
function HostDraft() {
  const [draft, setDraft] = useState('');
  const [outcome, setOutcome] = useState<(typeof outcomes)[number]>('succeeds');
  const [log, setLog] = useState<string[]>([]);
  const submit = (text: string) =>
    new Promise<void>((resolve, reject) => {
      setLog((list) => [...list, `sent: ${text}`]);
      setTimeout(() => {
        if (outcome === 'fails') {
          setLog((list) => [...list, `failed: ${text}`]);
          reject(new Error('The server refused the comment.'));
        } else {
          setLog((list) => [...list, `saved: ${text}`]);
          resolve();
        }
      }, 1000);
    });
  return (
    <div data-lab-demo="host-draft">
      <SegmentedChoice
        aria-label="Submit"
        size="sm"
        sizing="content"
        options={outcomes.map((value) => ({ id: value, label: value }))}
        value={outcome}
        onChange={(value) => {
          const match = outcomes.find((option) => option === value);
          if (match) setOutcome(match);
        }}
      />{' '}
      <Button size="sm" variant="secondary" onPress={() => setDraft('Looks good to me.')}>
        Replace the draft
      </Button>{' '}
      <Button size="sm" variant="secondary" onPress={() => setDraft('')}>
        Reset the draft
      </Button>
      <CommentComposer
        label="Reply"
        placeholder="Write a reply to Maria"
        value={draft}
        onChange={setDraft}
        onSubmit={submit}
        // The log already says the submit failed; the composer keeps the draft for another try.
        onSubmitError={() => undefined}
      />
      <LabOutput name="draft">{JSON.stringify(draft)}</LabOutput>
      <ol data-lab-output="submits">
        {log.map((entry, index) => (
          <li key={index}>{entry}</li>
        ))}
      </ol>
    </div>
  );
}

/**
 * A composer the reader opens, which takes focus as it mounts; with mentions its rich text box
 * mounts its editable after the composer's own effects.
 */
function OpenOnDemand({ withMentions = false }: { withMentions?: boolean }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <div data-lab-demo={withMentions ? 'focus-on-mount-mentions' : 'focus-on-mount'}>
      <Button size="sm" onPress={() => setOpen((open) => !open)}>
        {isOpen ? 'Close the reply' : 'Reply'}
      </Button>
      {isOpen ? (
        <CommentComposer
          label="Quick reply"
          placeholder="Say something kind"
          autoFocus
          mentions={withMentions ? sampleMentions : undefined}
          onSubmit={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

export function CommentComposerHostCases() {
  return (
    <div data-lab-family="comment-composer-host-cases">
      <LabSection
        title="Draft the page owns"
        description="value and onChange bind the draft to the page, which can replace or reset it. A submit settles after a second: a success clears the draft only if it is still the one sent, and a failure keeps it. Change the draft while a submit is pending to see the difference."
      >
        <HostDraft />
      </LabSection>
      <LabSection
        title="Sending a saved draft"
        description="Send a reply and remount the editor while the reply is pending. Accept the reply to clear the saved draft. Repeat and edit the draft before accepting to keep the new text."
      >
        <PendingDraft />
      </LabSection>
      <LabSection
        title="Placeholder and focus on mount"
        description="Reply mounts a composer with its own placeholder that takes focus as it appears; Cancel or a submit closes it."
      >
        <OpenOnDemand />
      </LabSection>
      <LabSection
        title="Focus on mount with mentions"
        description="The same reply with mentions: the rich text box takes focus once its editable exists."
      >
        <OpenOnDemand withMentions />
      </LabSection>
      <LabSection
        title="Drafts with separate mention lists"
        description="In the kitchen, type @ to find Ana and the Bakers group. They share an id. Enter or Tab inserts the highlighted choice. Ctrl+Enter or Command+Enter sends the current text. Try typing @[Ana](7) or prefix it with a backslash to quote it. Switch drafts to try another list with its own undo history."
      >
        <MentionDrafts />
      </LabSection>
    </div>
  );
}
