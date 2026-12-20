import { useState } from 'react';
import { CommentThreadReply } from '../../src/components/comment-thread/formatted/index.js';
import { CommentText, CommentThread } from '../../src/components/comment-thread/index.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { sampleMentions } from './comment-mention-samples.js';
import { samplePicture } from './people-samples.js';

const maria = { name: 'Maria Santos', colorKey: 'maria' };
const jon = { name: 'Jon Berg', src: samplePicture, colorKey: 'jon' };

interface MathComment {
  id: number;
  author: typeof maria | typeof jon;
  text: string;
  isEdited?: boolean;
}

const seeded: MathComment[] = [
  {
    id: 1,
    author: jon,
    text: [
      '@[Maria Santos](maria) the cooling step looks off. With $k = 0.12$ per minute the temperature after $t$ minutes is',
      '',
      String.raw`$$T(t) = T_a + (T_0 - T_a)\,e^{-kt}$$`,
      '',
      String.raw`so it takes about $\frac{\ln 2}{k} \approx 5.8$ minutes to halve the gap, not 10.`,
    ].join('\n'),
  },
  {
    id: 2,
    author: maria,
    text: [
      'Good catch. The batch sizes add up too:',
      '',
      String.raw`- jars: $\sum_{i=1}^{n} w_i \le 12\,\text{kg}$`,
      '- labels cost $5 and $10 per roll, so prices stay text',
      '- code keeps its dollars: `echo $HOME`',
      '',
      String.raw`$$\begin{aligned} a &= b + c \\ d &= \sqrt{a^2 + 1} \end{aligned}$$`,
    ].join('\n'),
  },
];

/**
 * A thread whose comments read `$…$` and `$$…$$` as math. Reply in the composer with math in your
 * own text; it typesets once posted. Prices and code keep their dollar signs.
 */
export function MathThread() {
  const [comments, setComments] = useState(seeded);
  const update = (id: number, text: string) =>
    setComments((list) =>
      list.map((entry) => (entry.id === id ? { ...entry, text, isEdited: true } : entry)),
    );
  return (
    <CommentThread
      data-lab-thread="math"
      quote="Cooling times for the second batch"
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
        />
      ))}
    </CommentThread>
  );
}

const playground = [
  String.raw`Inline $e^{i\pi} + 1 = 0$ and a block:`,
  '',
  String.raw`$$\int_0^1 x^2\,dx = \frac{1}{3}$$`,
  '',
  String.raw`Broken math stays as written: $\frac{1}{$ and so do prices, $3 or $4.`,
].join('\n');

/** Type a comment and see it read with math on, in both Markdown formats. */
export function MathPlayground() {
  const [text, setText] = useState(playground);
  return (
    <div data-lab-demo="comment-math" style={{ display: 'grid', gap: '0.75rem' }}>
      <TextField label="Comment text" multiline minRows={5} value={text} onChange={setText} />
      <dl style={{ display: 'grid', gap: '0.5rem', margin: 0 }}>
        <dt>markdown</dt>
        <dd style={{ margin: 0 }}>
          <CommentText text={text} format="markdown" />
        </dd>
        <dt>markdown-inline</dt>
        <dd style={{ margin: 0 }}>
          <CommentText text={text} format="markdown-inline" />
        </dd>
        <dt>{'markdown, math={false}'}</dt>
        <dd style={{ margin: 0 }}>
          <CommentText text={text} format="markdown" math={false} />
        </dd>
      </dl>
    </div>
  );
}
