import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  CommentText,
  CommentThread,
  CommentThreadReply,
} from '../../src/components/comment-thread/index.js';
import { samplePicture } from './people-samples.js';

const maria = { name: 'Maria Santos', colorKey: 'maria' };
const jon = { name: 'Jon Berg', src: samplePicture, colorKey: 'jon' };
const time = '2026-04-20T09:40:00';

interface SampleThread {
  id: string;
  marker: string;
  /** The quoted title, read as inline Markdown. */
  title: string;
  comments: readonly { author: typeof maria | typeof jon; text: string }[];
}

const threads: readonly SampleThread[] = [
  {
    id: 'samples',
    marker: 'Marker 1',
    title: 'Ship the **tasting samples** by Friday, see [the list](https://example.com/list)',
    comments: [
      { author: jon, text: 'Can we move this to Monday? The pears are not ripe yet.' },
      { author: maria, text: 'Monday works for the kitchen.' },
    ],
  },
  {
    id: 'labels',
    marker: 'Marker 2',
    title: 'Print the _new labels_ in `A6`',
    comments: [{ author: maria, text: 'The proofs are on my desk.' }],
  },
];

/**
 * Collapsible threads with Markdown titles. Each starts collapsed; its toggle, or a click on its
 * title away from the link, opens it. Selecting a marker selects its thread, which expands it and,
 * with composerOnSelect, shows its reply box. Expanded state is controlled and reported below.
 */
export function CollapsibleThreads() {
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const setOne = (id: string, isExpanded: boolean) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (isExpanded) next.add(id);
      else next.delete(id);
      return next;
    });
  return (
    <div data-lab-demo="collapsible" style={{ display: 'grid', gap: 8, maxWidth: 440 }}>
      <div role="group" aria-label="Markers" style={{ display: 'flex', gap: 4 }}>
        {threads.map((thread) => (
          <Button
            key={thread.id}
            size="sm"
            variant={selected === thread.id ? 'primary' : 'secondary'}
            aria-pressed={selected === thread.id}
            onPress={() => setSelected(selected === thread.id ? null : thread.id)}
          >
            {thread.marker}
          </Button>
        ))}
      </div>
      {threads.map((thread) => (
        <CommentThread
          key={thread.id}
          data-lab-thread={`collapsible-${thread.id}`}
          aria-label={thread.marker}
          isCollapsible
          isExpanded={expanded.has(thread.id)}
          onExpandedChange={(isExpanded) => setOne(thread.id, isExpanded)}
          isSelected={selected === thread.id}
          composerOnSelect
          quote={<CommentText format="markdown-inline" text={thread.title} />}
          onResolvedChange={() => undefined}
          menuItems={[{ id: 'copy-link', label: 'Copy link' }]}
          onReply={() => undefined}
        >
          {thread.comments.map((entry) => (
            <CommentThreadReply
              key={entry.text}
              author={entry.author}
              time={time}
              text={entry.text}
            />
          ))}
        </CommentThread>
      ))}
      <p>Expanded: {[...expanded].join(', ') || 'none'}</p>
    </div>
  );
}
