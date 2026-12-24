import { Activity, useState } from 'react';

import { Button } from '../../src/components/button/button.js';
import { CommentComposer } from '../../src/components/comment-composer/comment-composer.js';
import { Switch } from '../../src/components/switch/switch.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { CommentComposerHostCases } from './comment-composer-host-cases.js';
import { CommentComposerImageCases } from './comment-image-cases.js';
import { sampleMentions } from './comment-mention-samples.js';
import { LabReadout } from './lab-output.js';

const drafts = { empty: '', draft: 'The pears arrive on Tuesday.\nCan we move the tasting?' };

/** Submits after a delay, failing when asked, so the pending state and a kept draft show. */
function PendingComposer() {
  const [isVisible, setVisible] = useState(true);
  const [shouldFail, setShouldFail] = useState(false);
  const [posted, setPosted] = useState<string[]>([]);
  const [status, setStatus] = useState('idle');
  const submit = (text: string) =>
    new Promise<void>((resolve, reject) => {
      setStatus('sending');
      window.setTimeout(() => {
        if (shouldFail) {
          setStatus('failed');
          reject(new Error('offline'));
          return;
        }
        setStatus('sent');
        setPosted((list) => [...list, text]);
        resolve();
      }, 1500);
    });
  return (
    <div>
      <Switch isSelected={shouldFail} onChange={setShouldFail}>
        Fail the next submit
      </Switch>
      <Button size="sm" onPress={() => setVisible(!isVisible)}>
        {isVisible ? 'Hide reply' : 'Show reply'}
      </Button>
      <Activity mode={isVisible ? 'visible' : 'hidden'}>
        <CommentComposer
          label="Reply"
          submitLabel="Send"
          onSubmit={submit}
          data-lab-composer="pending"
        />
      </Activity>
      <LabReadout name="status" label="Status" value={status} />
      <ol data-lab-output="posted">
        {posted.map((text, index) => (
          <li key={index}>
            <pre>{text}</pre>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The page can release its draft to the composer without reverting to the original text. */
function DraftHandover() {
  const [controlled, setControlled] = useState(true);
  const [draft, setDraft] = useState('Draft from the page');
  return (
    <div>
      <Switch isSelected={controlled} onChange={setControlled}>
        Page controls the draft
      </Switch>
      <CommentComposer
        label="Local reply"
        value={controlled ? draft : undefined}
        onChange={setDraft}
        onSubmit={() => {}}
      />
    </div>
  );
}

/** A draft kept in the provider storage: unmount the composer and mount it again to resume. */
function StoredDraft() {
  const [isShown, setIsShown] = useState(true);
  const [cancelled, setCancelled] = useState(0);
  return (
    <div>
      <Button size="sm" onPress={() => setIsShown((shown) => !shown)}>
        {isShown ? 'Unmount composer' : 'Mount composer'}
      </Button>
      {isShown ? (
        <CommentComposer
          persistKey="lab:comment-draft"
          onSubmit={() => {}}
          onCancel={() => setCancelled((count) => count + 1)}
          data-lab-composer="stored"
        />
      ) : null}
      <LabReadout name="cancelled" label="Cancelled" value={cancelled} />
    </div>
  );
}

/** A composer that mentions people: the submitted text keeps each mention as its token. */
function MentionComposer() {
  const [posted, setPosted] = useState<string[]>([]);
  return (
    <div>
      <CommentComposer
        mentions={sampleMentions}
        defaultValue="@[Lena Ortiz](lena) can you taste the pear sauce?"
        onSubmit={(text) => setPosted((list) => [...list, text])}
        data-lab-composer="mentions"
      />
      <ol data-lab-output="mentions">
        {posted.map((text, index) => (
          <li key={index}>{text}</li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Two one-row reply boxes with mentions: the first stands in as a plain text box until focus
 * enters, then hands the draft and focus to the mention field; the second has the field from the
 * start, so the two can be compared.
 */
function DeferredComposers() {
  const [showsAutofocus, setShowsAutofocus] = useState(false);
  return (
    <div>
      {[true, false].map((deferred) => (
        <CommentComposer
          key={String(deferred)}
          mentions={sampleMentions}
          deferMentions={deferred}
          minRows={1}
          actionsOnFocus
          label="Reply"
          submitLabel="Reply"
          onSubmit={() => undefined}
          data-lab-composer={deferred ? 'deferred' : 'not-deferred'}
        />
      ))}
      <CommentComposer
        label="Resume draft"
        mentions={sampleMentions}
        defaultValue="Taste the pear sauce before serving."
        deferMentions
        onSubmit={() => undefined}
        data-lab-composer="deferred-draft"
      />
      <Button size="sm" onPress={() => setShowsAutofocus((shown) => !shown)}>
        {showsAutofocus ? 'Remove autofocus reply' : 'Add autofocus reply'}
      </Button>
      {showsAutofocus ? (
        <CommentComposer
          label="Autofocus reply"
          mentions={sampleMentions}
          deferMentions
          autoFocus
          onSubmit={() => undefined}
          data-lab-composer="deferred-autofocus"
        />
      ) : null}
    </div>
  );
}

const threads = ['Orchard', 'Market'] as const;

/** One composer that moves between threads, each with its own stored draft, sending slowly. */
function ThreadDrafts() {
  const [thread, setThread] = useState<(typeof threads)[number]>('Orchard');
  const [posted, setPosted] = useState<string[]>([]);
  const submit = (text: string) =>
    new Promise<void>((resolve) => {
      window.setTimeout(() => {
        setPosted((list) => [...list, text]);
        resolve();
      }, 1500);
    });
  return (
    <div>
      {threads.map((name) => (
        <Button key={name} size="sm" isDisabled={name === thread} onPress={() => setThread(name)}>
          {`Open ${name}`}
        </Button>
      ))}
      <CommentComposer
        label={`Reply in ${thread}`}
        persistKey={`lab:thread-draft:${thread}`}
        onSubmit={submit}
        data-lab-composer="threads"
      />
      <ol data-lab-output="thread-posted">
        {posted.map((text, index) => (
          <li key={index}>{text}</li>
        ))}
      </ol>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="States"
      description="Empty and with a draft, with and without onCancel (which keeps Cancel shown), and disabled."
    >
      <StateMatrix
        axes={{
          draft: ['empty', 'draft'],
          state: ['default', 'with onCancel', 'disabled'],
        }}
        render={({ draft, state }) => (
          <CommentComposer
            defaultValue={drafts[draft]}
            onSubmit={() => {}}
            onCancel={state === 'with onCancel' ? () => {} : undefined}
            isDisabled={state === 'disabled'}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Pending submits"
      description="Hide and show a sending reply to check that an accepted draft clears. Ctrl+Enter or Command+Enter sends the full draft, including indentation. The composer stays pending for 1.5 seconds. A failed submit keeps the draft and shows an alert until you edit, retry or cancel. Text typed while it sends stays once the submit succeeds. Keys that confirm or cancel an input method composition neither send nor cancel."
    >
      <PendingComposer />
    </LabSection>
    <LabSection
      title="Draft handover"
      description="Edit the reply and turn off page control. Without a storage key the composer keeps the latest text. You can continue editing it."
    >
      <DraftHandover />
    </LabSection>
    <LabSection
      title="Stored draft"
      description="With persistKey, type, unmount and mount again: the draft comes back from the provider storage. Escape or Cancel clears it."
    >
      <StoredDraft />
    </LabSection>
    <LabSection
      title="Switching threads"
      description="Submit in one thread, edit the other thread's draft, then return before the submit settles. The submitted draft clears after acceptance and the other thread keeps its edits. Retyping the submitted words before switching threads keeps them as a new draft."
    >
      <ThreadDrafts />
    </LabSection>
    <LabSection
      title="Mentions"
      description="With mentions, type @ and a few letters: the list shows the people the host's search finds after a short delay. Arrows and Enter insert a person as a chip that Backspace removes whole. Ctrl+Enter sends the text with each mention as its @[Name](id) token, listed below. Try pasting a token and using undo and redo. Copying keeps each line and code fence. Type inside paired backticks to keep @ literal."
    >
      <MentionComposer />
    </LabSection>
    <LabSection
      title="Deferred mentions"
      description="The first reply box starts out plain and hands focus to the mention field when you enter it. The second shows the mention field from the start. Click inside Resume draft to continue editing at the selected position. Add autofocus reply to mount a composer that focuses its mention field immediately."
    >
      <DeferredComposers />
    </LabSection>
    <CommentComposerImageCases />
    <CommentComposerHostCases />
  </>,
);
