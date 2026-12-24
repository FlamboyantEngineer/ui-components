import { useState } from 'react';

import { CommentComposer } from '../../src/components/comment-composer/comment-composer.js';
import { CommentThread } from '../../src/components/comment-thread/comment-thread.js';
import { CommentThreadReply } from '../../src/components/comment-thread/index.js';
import { renderKatexMath } from '../../src/components/math-preview/index.js';
import { ReactionBar, type ReactionEntry } from '../../src/components/reaction-bar/reaction-bar.js';
import { Switch } from '../../src/components/switch/switch.js';
import { LinkGlyph } from '../../src/core/glyphs.js';
import { UiProvider } from '../../src/core/provider.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { CommentThreadImageCases } from './comment-image-cases.js';
import { ActivityThread, HighlightThread } from './comment-thread-activity-cases.js';
import { CollapsibleThreads } from './comment-thread-collapse-cases.js';
import { CommentThreadHeaderCases } from './comment-thread-header-cases.js';
import { BlockMarkdownThread } from './comment-thread-markdown.js';
import { MathPlayground, MathThread } from './comment-thread-math.js';
import {
  BuiltInMentionThread,
  MarkdownComments,
  MentionThread,
} from './comment-thread-mentions.js';
import { CommentThreadMutationCases } from './comment-thread-mutation-cases.js';
import { CommentThreadZoneCases } from './comment-thread-zone-cases.js';
import { LabReadout } from './lab-output.js';
import { samplePicture } from './people-samples.js';

const maria = { name: 'Maria Santos', colorKey: 'maria' };
const jon = { name: 'Jon Berg', src: samplePicture, colorKey: 'jon' };
const lena = { name: 'Lena Ortiz', colorKey: 'lena' };
const people = [maria, jon, lena];

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

/** A fixed reading clock, so the frozen section reads the same on every visit. */
const getNow = () => new Date(2026, 3, 20, 10, 30);

const quote = 'Ship the tasting samples by Friday';

interface LabComment {
  id: number;
  author: (typeof people)[number];
  time: string;
  text: string;
  isEdited?: boolean;
  reactions: ReactionEntry[];
}

const opening: LabComment[] = [
  {
    id: 1,
    author: jon,
    time: minutesAgo(180),
    text: 'Can we move this to Monday? The pears are not ripe yet.',
    reactions: [{ emoji: '👍', people: ['Lena Ortiz'] }],
  },
  {
    id: 2,
    author: maria,
    time: minutesAgo(42),
    text: 'Monday works for the kitchen.',
    isEdited: true,
    reactions: [],
  },
  { id: 3, author: lena, time: minutesAgo(5), text: 'Agreed, Monday it is.', reactions: [] },
];

const fruit = ['Apples', 'Bananas', 'Cherries', 'Dates', 'Figs', 'Grapes', 'Kiwis'];
const longThread: LabComment[] = fruit.map((name, index) => ({
  id: index + 1,
  author: people[index % people.length] ?? maria,
  time: minutesAgo(60 - index * 5),
  text: `${name} are on the list.`,
  reactions: [],
}));

/** Toggles the reader's reaction, as a host keeping the counts would. */
function toggleReaction(reactions: ReactionEntry[], emoji: string, isReacted: boolean) {
  const found = reactions.some((reaction) => reaction.emoji === emoji);
  const list = found ? reactions : [...reactions, { emoji, people: [] }];
  return list.map((reaction) => {
    if (reaction.emoji !== emoji) return reaction;
    const others = (reaction.people ?? []).filter((name) => name !== maria.name);
    return { ...reaction, isReacted, people: isReacted ? [maria.name, ...others] : others };
  });
}

/** Comments as an array of elements, so the thread lists and collapses each one. */
function renderComments(comments: readonly LabComment[]) {
  return comments.map((comment) => (
    <CommentThreadReply
      key={comment.id}
      author={comment.author}
      time={comment.time}
      text={comment.text}
      isEdited={comment.isEdited}
      onEdit={() => {}}
      onDelete={() => {}}
      reactions={<ReactionBar reactions={comment.reactions} />}
    />
  ));
}

/** A thread the reader can reply to, react in, edit and delete their own comments, and resolve. */
function LiveThread() {
  const [comments, setComments] = useState(opening);
  const [limitReplies, setLimitReplies] = useState(false);
  const [failNext, setFailNext] = useState(false);
  const [canChange, setCanChange] = useState(true);
  const [confirmsDelete, setConfirmsDelete] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState('nothing yet');
  const update = (id: number, change: (comment: LabComment) => LabComment) =>
    setComments((list) => list.map((comment) => (comment.id === id ? change(comment) : comment)));
  const reply = (text: string) => {
    if (failNext) return Promise.reject(new Error('offline'));
    setError(null);
    setComments((list) => [
      ...list,
      {
        id: (list.at(-1)?.id ?? 0) + 1,
        author: maria,
        time: new Date().toISOString(),
        text,
        reactions: [],
      },
    ]);
    return undefined;
  };
  // Edits and deletes reach the host after a moment, and fail while the failure switch is on.
  const settle = (change: () => void) =>
    new Promise<void>((resolve, reject) => {
      setTimeout(() => {
        if (failNext) {
          reject(new Error('The change could not be saved. Try again.'));
          return;
        }
        change();
        resolve();
      }, 600);
    });
  const isMine = (comment: LabComment) => canChange && comment.author === maria;
  return (
    <div>
      <Switch isSelected={failNext} onChange={setFailNext}>
        Fail the next reply, edit, delete or resolve
      </Switch>{' '}
      <Switch isSelected={canChange} onChange={setCanChange}>
        Allow changing my comments
      </Switch>{' '}
      <Switch isSelected={confirmsDelete} onChange={setConfirmsDelete}>
        Confirm before deleting
      </Switch>{' '}
      <Switch isSelected={limitReplies} onChange={setLimitReplies}>
        Show only the latest two replies
      </Switch>
      <CommentThread
        quote={quote}
        confirmsDelete={confirmsDelete}
        visibleReplies={limitReplies ? 2 : undefined}
        reply={{
          onSubmit: reply,
          onSubmitError: () => setError('The reply could not be posted. Try again.'),
        }}
        defaultResolved={false}
        onResolvedChange={(isResolved) =>
          settle(() => setLastAction(isResolved ? 'resolved' : 'reopened'))
        }
        onResolvedChangeError={() => setError('The thread could not be resolved. Try again.')}
        error={error}
        data-lab-thread="live"
      >
        {comments.map((comment) => (
          <CommentThreadReply
            key={comment.id}
            author={comment.author}
            time={comment.time}
            text={comment.text}
            isEdited={comment.isEdited}
            menuItems={[{ id: 'copy-link', label: 'Copy link', icon: LinkGlyph }]}
            onAction={(key) => setLastAction(`${String(key)} on comment ${comment.id}`)}
            onEdit={
              isMine(comment)
                ? (text) =>
                    settle(() =>
                      update(comment.id, (current) => ({ ...current, text, isEdited: true })),
                    )
                : undefined
            }
            onDelete={
              isMine(comment)
                ? () =>
                    settle(() =>
                      setComments((list) => list.filter((item) => item.id !== comment.id)),
                    )
                : undefined
            }
            onDeleteError={() => setError('The comment could not be deleted. Try again.')}
            reactions={
              <ReactionBar
                reactions={comment.reactions}
                onToggle={(emoji, isReacted) =>
                  update(comment.id, (current) => ({
                    ...current,
                    reactions: toggleReaction(current.reactions, emoji, isReacted),
                  }))
                }
              />
            }
          />
        ))}
      </CommentThread>
      <LabReadout name="action" label="Last action" value={lastAction} />
    </div>
  );
}

/** Bodies rendered by the caller, with a caller composer and editor in place of the defaults. */
function CallerContent() {
  const [text, setText] = useState('Use **bold** for the deadline.');
  return (
    <CommentThread
      composer={
        <CommentComposer
          label="Reply in Markdown"
          placeholder="**bold**, _italic_"
          onSubmit={() => {}}
        />
      }
      data-lab-thread="caller"
    >
      <CommentThreadReply
        author={jon}
        time={minutesAgo(12)}
        text={text}
        onEdit={setText}
        renderEditor={(options) => (
          <CommentComposer {...options} label="Edit Markdown" submitLabel="Update" autoFocus />
        )}
      >
        {text
          .split('**')
          .map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part))}
      </CommentThreadReply>
    </CommentThread>
  );
}

/** A long thread with icon-only Resolve and Reopen, indented or flat. */
function IndentedThread({ isIndented }: { isIndented: boolean }) {
  const [isResolved, setIsResolved] = useState(false);
  return (
    <CommentThread
      quote={quote}
      resolveIconOnly
      indentReplies={isIndented}
      isResolved={isResolved}
      onResolvedChange={setIsResolved}
      visibleReplies={2}
      reply={{ onSubmit: () => {} }}
      data-lab-thread={isIndented ? 'indented' : 'flat'}
    >
      {renderComments(longThread.slice(0, 5))}
    </CommentThread>
  );
}

/** A resolved thread with a text or icon-only Resolved chip, interactive or read-only. */
function StatusThread({
  chip,
  mode,
}: {
  chip: 'text' | 'icon';
  mode: 'interactive' | 'read-only';
}) {
  const [isResolved, setIsResolved] = useState(true);
  const isIcon = chip === 'icon';
  return (
    <CommentThread
      quote={quote}
      statusIconOnly={isIcon}
      resolveIconOnly={isIcon}
      indentReplies={isIcon}
      isResolved={isResolved}
      onResolvedChange={setIsResolved}
      isReadOnly={mode === 'read-only'}
      reply={{ onSubmit: () => {} }}
      data-lab-thread={`status-${chip}-${mode}`}
    >
      {renderComments(longThread.slice(0, 2))}
    </CommentThread>
  );
}

mountLab(
  <>
    <LabSection
      title="States"
      description="A new thread with only its composer, an open discussion and a resolved one, interactive and read-only."
    >
      <StateMatrix
        axes={{ thread: ['new', 'open', 'resolved'], mode: ['interactive', 'read-only'] }}
        render={({ thread, mode }) => (
          <CommentThread
            quote={quote}
            isResolved={thread === 'resolved'}
            onResolvedChange={() => {}}
            isReadOnly={mode === 'read-only'}
            isSelected={thread === 'open' && mode === 'interactive'}
            reply={{ onSubmit: () => {} }}
          >
            {thread === 'new' ? null : renderComments(opening.slice(0, 2))}
          </CommentThread>
        )}
      />
    </LabSection>
    <LabSection
      title="Long thread"
      description="Seven comments showing the opening one and the latest two; the button reveals the rest and focuses the first revealed reply. The replies come in a fragment, and count one by one."
    >
      <CommentThread visibleReplies={2} data-lab-thread="long">
        {renderComments(longThread.slice(0, 1))}
        <>{renderComments(longThread.slice(1))}</>
      </CommentThread>
    </LabSection>
    <LabSection
      title="Icon resolve and indented replies"
      description="Resolve and Reopen as icon buttons named by their tooltip, and every reply indented whole under the opening comment, beside flat replies. The long thread shows its latest two replies: reveal the rest, which indent alike. Resolve, then reopen."
    >
      <StateMatrix
        axes={{ replies: ['indented', 'flat'] }}
        render={({ replies }) => <IndentedThread isIndented={replies === 'indented'} />}
      />
    </LabSection>
    <LabSection
      title="State chips"
      description="The Resolved chip as text, or as an icon-only chip named by its tooltip (hover it or Tab to it), beside the icon-only Resolve and Reopen and indented replies. Reopen and resolve the interactive threads; the read-only ones keep the chip with no action."
    >
      <StateMatrix
        axes={{ chip: ['text', 'icon'], mode: ['interactive', 'read-only'] }}
        render={({ chip, mode }) => <StatusThread chip={chip} mode={mode} />}
      />
    </LabSection>
    <LabSection
      title="Live"
      description="Reply with Ctrl+Enter, react, edit or delete a comment, or resolve and reopen the thread. Try a failed save, or withdraw permission to edit while the editor is open. To see a draft survive a new reply, turn on the two-reply limit, edit the first reply and post another."
    >
      <LiveThread />
    </LabSection>
    <CommentThreadMutationCases />
    <LabSection
      title="Mentions, emoji and reactions"
      description="The thread's composer and editor are the rich composer: type @ and pick a person to insert a pill, or use the emoji button to insert at the caret. Sent comments draw their mentions as pills through the chat parts renderer, and editing your own comment starts from its mentions and keeps them. Add a reaction from the smiley button, or press a reaction to toggle yours."
    >
      <MentionThread />
    </LabSection>
    <LabSection
      title="Built-in mentions"
      description="With mentions, the default composer and editor take @: pick a person and they go into the text as a token. Each comment draws its text with CommentText, whose chips open the person's card. Edit your own comment: it starts with its mentions as chips."
    >
      <BuiltInMentionThread />
    </LabSection>
    <LabSection
      title="Activity rows"
      description="Replies take a second to post: a pending row offers Cancel, every second reply fails with Retry, and the switch shows Jon typing. Each change is announced politely."
    >
      <ActivityThread />
    </LabSection>
    <LabSection
      title="Collapsible threads"
      description="Select a marker to expand its thread and show the reply box. Click a title or use its toggle to collapse the thread. Switching off collapse keeps drafts intact. The second thread accepts mentions and loads its editor on focus."
    >
      <CollapsibleThreads />
    </LabSection>
    <LabSection
      title="Highlighted comment"
      description="Pick a comment to bring it into view. If the thread is collapsed, it scrolls to the comment when you expand it."
    >
      <HighlightThread />
    </LabSection>
    <LabSection
      title="Inline Markdown"
      description="CommentText with format markdown-inline reads emphasis, code spans and safe links around the mention chips, and keeps raw HTML as text; plain shows the same text as written. Below, parse reads the host's own mention format, <@id|Name>, into chips."
    >
      <MarkdownComments />
    </LabSection>
    <LabSection
      title="Block Markdown"
      description="Formatted replies support lists, tasks, quotes, code blocks and tables. Mention chips stay visible outside code. Try editing your reply in Markdown."
    >
      <BlockMarkdownThread />
    </LabSection>
    <CommentThreadImageCases />
    <LabSection
      title="Math"
      description="Markdown comments read $…$ as inline math and $$…$$ as a display equation, typeset by the provider's renderMath (KaTeX here, set once on UiProvider). Prices ($5 and $10), escaped \$ and code keep their dollar signs; math that does not typeset shows as written. Reply with math of your own."
    >
      <UiProvider renderMath={renderKatexMath}>
        <MathThread />
      </UiProvider>
    </LabSection>
    <LabSection
      title="Math playground"
      description="Type comment text and see it read with math on, in block and inline Markdown, beside how it reads with math={false}."
    >
      <UiProvider renderMath={renderKatexMath}>
        <MathPlayground />
      </UiProvider>
    </LabSection>
    <LabSection
      title="Frozen clock"
      description="Comments read against a fixed clock, with dates after seven days or after one."
    >
      <StateMatrix
        axes={{ fallback: ['7 days', '1 day'] }}
        render={({ fallback }) => (
          <CommentThread isReadOnly>
            {[
              { id: 'a', author: jon, time: '2026-04-20T10:18:00', text: 'Pears are in.' },
              { id: 'b', author: lena, time: '2026-04-17T16:00:00', text: 'Plums next week.' },
            ].map((comment) => (
              <CommentThreadReply
                key={comment.id}
                author={comment.author}
                time={comment.time}
                text={comment.text}
                getNow={getNow}
                fallbackAfterDays={fallback === '7 days' ? 7 : 1}
              />
            ))}
          </CommentThread>
        )}
      />
    </LabSection>
    <LabSection
      title="Caller content"
      description="A body the caller renders (bold from Markdown-like text), a caller composer and a caller editor."
    >
      <CallerContent />
    </LabSection>
    <CommentThreadHeaderCases />
    <CommentThreadZoneCases />
  </>,
);
