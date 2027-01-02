import { useState } from 'react';
import { CommentThreadReply } from '../../src/components/comment-thread/formatted/index.js';
import { CommentThread } from '../../src/components/comment-thread/index.js';
import { renderSampleCard, sampleMentions } from './comment-mention-samples.js';
import { jonWithPicture as jon, maria } from './people-samples.js';

interface MarkdownComment {
  id: number;
  author: typeof maria | typeof jon;
  text: string;
  isEdited?: boolean;
}

const seeded: MarkdownComment[] = [
  {
    id: 1,
    author: jon,
    text: [
      '@[Lena Ortiz](lena) before Friday, could you:',
      '',
      '1. Taste the **pear sauce**',
      '2. Check the labels',
      '   - front: _name and weight_',
      '   - back: allergens',
      '',
      '- [x] Jars washed',
      '- [ ] Lids ordered',
      '',
      'Ask @group[Bakers](bakers) to review. Leave @[](reviewer) until someone signs up.',
    ].join('\n'),
  },
  {
    id: 2,
    author: maria,
    text: [
      '> The sauce is a little thin.',
      '',
      'Agreed. Counts so far, from `stock.csv`:',
      '',
      '| Item | Jars | Left |',
      '| :--- | ---: | ---: |',
      '| Pear sauce | 24 | 6 |',
      '| Plum jam | 18 | 11 |',
      '',
      '```',
      'thicken: 10 min, low heat',
      'ask: @[Jon Berg](jon)',
      '```',
      '',
      'See [the recipe](https://example.com/recipe), @[Jon Berg](jon).',
    ].join('\n'),
  },
];

/**
 * A thread whose comments read as block Markdown: lists and task lists, a quote, a table and a
 * code block around mention chips. Replies and edits are written as Markdown in the default
 * composer, with `@` for mentions.
 */
export function BlockMarkdownThread() {
  const [comments, setComments] = useState(seeded);
  const update = (id: number, text: string) =>
    setComments((list) =>
      list.map((entry) => (entry.id === id ? { ...entry, text, isEdited: true } : entry)),
    );
  return (
    <CommentThread
      data-lab-thread="block-markdown"
      quote="Ship the tasting samples by Friday"
      mentions={sampleMentions}
      reply={{
        onSubmit: (text) =>
          setComments((list) => [...list, { id: list.length + 1, author: maria, text }]),
      }}
    >
      {comments.map((comment) => (
        <CommentThreadReply
          key={comment.id}
          author={comment.author}
          time="2026-04-20T09:40:00"
          text={comment.text}
          isEdited={comment.isEdited}
          onEdit={comment.author === maria ? (text) => update(comment.id, text) : undefined}
          format="markdown"
          renderMentionCard={(person) => person.kind === 'person' && renderSampleCard(person)}
        />
      ))}
    </CommentThread>
  );
}

/** A thread with webLinks and linkSchemes: written addresses and the host's own links open. */
export function LinkedMarkdownThread() {
  return (
    <CommentThread data-lab-thread="web-links" webLinks linkSchemes={['app']}>
      <CommentThreadReply
        author={jon}
        time="2026-04-20T09:40:00"
        text="The label sizes are listed at www.example.com/labels, and [the settings](app:settings) hold the printer."
        format="markdown"
      />
      <CommentThreadReply
        author={maria}
        time="2026-04-20T09:42:00"
        text="Thanks, the printer notes at https://example.org/printer (page 2) helped."
      />
    </CommentThread>
  );
}
