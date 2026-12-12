import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { CommentThreadReply as FormattedReply } from '../../src/components/comment-thread/formatted/index.js';
import {
  CommentText,
  CommentThread,
  CommentThreadReply,
} from '../../src/components/comment-thread/index.js';
import { Switch } from '../../src/components/switch/switch.js';
import { renderSampleCard, sampleMentions } from './comment-mention-samples.js';
import { LabOutput } from './lab-output.js';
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
    title: 'Print the _new labels_ in `A6` for @[Jon Berg](jon)',
    comments: [{ author: maria, text: 'The proofs are on my desk.' }],
  },
];

/** The host owns expansion. Selecting a marker reveals that thread's reply box. */
function MarkerThreads() {
  const [isCollapsible, setCollapsible] = useState(true);
  const [posted, setPosted] = useState('');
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
      <Switch isSelected={isCollapsible} onChange={setCollapsible}>
        Allow collapsing threads
      </Switch>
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
          isCollapsible={isCollapsible}
          isExpanded={expanded.has(thread.id)}
          onExpandedChange={(isExpanded) => setOne(thread.id, isExpanded)}
          isSelected={selected === thread.id}
          quote={
            <CommentText
              format="markdown-inline"
              text={thread.title}
              renderCard={renderSampleCard}
            />
          }
          onResolvedChange={() => undefined}
          menuItems={[{ id: 'copy-link', label: 'Copy link' }]}
          mentions={thread.id === 'labels' ? sampleMentions : undefined}
          reply={{
            visibility: 'selected',
            onSubmit: setPosted,
            minRows: 1,
            actionsOnFocus: true,
            persistKey: thread.id === 'labels' ? 'lab-reply-labels' : undefined,
            deferMentions: true,
          }}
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
      <p>
        Last reply: <output>{posted}</output>
      </p>
      <p>Expanded: {[...expanded].join(', ') || 'none'}</p>
    </div>
  );
}

/** A narrow order form sends the required delivery note only while its editor is visible. */
function PackingList() {
  const [selected, setSelected] = useState(true);
  const [expanded, setExpanded] = useState(true);
  const [saved, setSaved] = useState('Not saved yet');
  return (
    <form
      aria-label="Packing list"
      style={{ maxWidth: 320 }}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setSaved(String(data.get('note') ?? 'No note'));
      }}
    >
      <p>
        Collapse the thread or turn off the note to save without sending it. Escape in the note
        collapses the thread.
      </p>
      <Switch isSelected={selected} onChange={setSelected}>
        Include delivery note
      </Switch>
      <CommentThread
        aria-label="Shipment"
        quote="Shipment 833cd3f18568404c83295401b70c70c9fa193e75946d3244"
        isCollapsible
        isExpanded={expanded}
        onExpandedChange={setExpanded}
        isSelected={selected}
        onResolvedChange={() => undefined}
        composerVisibility="selected"
        composer={
          <label>
            Delivery note
            <textarea
              name="note"
              required
              onKeyDown={(event) => {
                if (event.key === 'Escape') setExpanded(false);
              }}
            />
          </label>
        }
      >
        <FormattedReply
          author={{ name: 'Northside market delivery and distribution team' }}
          format="markdown"
          text={
            'Check the last column before packing.\n\n```csv\nItem,Weight,Number of boxes,Destination,Refrigerate on arrival\nPears,5 kg,2,Kitchen,Yes\n```'
          }
        />
      </CommentThread>
      <Button type="submit">Save packing list</Button>
      <LabOutput name="Saved note">{saved}</LabOutput>
    </form>
  );
}

export function CollapsibleThreads() {
  return (
    <>
      <MarkerThreads />
      <PackingList />
    </>
  );
}
