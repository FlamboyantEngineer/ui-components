// Reply scrolling: a sent message glides to the top of the view and the answer fills the space
// below it; a reader who scrolls up and back down stops where the conversation ends.

import { useEffect, useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  Chat,
  type ChatMessageData,
  type ChatSendFunction,
  useChatController,
} from '../../src/components/chat/index.js';
import { Stack } from '../../src/components/layout/layout.js';
import { sleep, streamText, withSteers } from './chat-agent-stream.js';
import { assistantPeople, plannerId, readerId, textMessage } from './chat-samples.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';

const short = 'The last ferry leaves at **six**.';
const medium =
  'Take the coastal path from the harbour: it climbs past the bakery and the stone wall, then levels out along the meadow. Allow about an hour to the lighthouse.\n\nCome back on the lower path, which is shaded after three, and stop at the north beach if the wind has dropped.';
const long = Array.from(
  { length: 7 },
  (_, index) =>
    `**Stop ${index + 1}.** Walk on from the last stop along the harbour wall, past the fishing huts and the small chapel, then up the steps to the viewpoint. The benches face the bay, and the afternoon light reaches them from about three. Keep to the left fork where the path divides.`,
).join('\n\n');

/** The reply for a message: `short`, `long` or anything else (a medium reply). */
function replyFor(text: string) {
  if (/\bshort\b/i.test(text)) return short;
  if (/\blong\b/i.test(text)) return long;
  return medium;
}

const answer: ChatSendFunction = async function* (messages, { signal }) {
  const question = messages.at(-1)?.parts.find((part) => part.type === 'text');
  await sleep(350, signal);
  yield* streamText(replyFor(question?.type === 'text' ? question.text : ''), signal);
};

/** The answer, taking the reader's steers while it streams. */
const steeringAnswer = withSteers(answer);

/** Earlier turns, so the chat starts idle at the bottom of a history taller than the view. */
function history(turns: number): ChatMessageData[] {
  return Array.from({ length: turns }, (_, index) => [
    textMessage({
      id: `q${index}`,
      authorId: readerId,
      time: '2026-04-20T09:58:00',
      text: `Question ${index + 1}: where next?`,
    }),
    textMessage({
      id: `a${index}`,
      authorId: plannerId,
      time: '2026-04-20T09:59:00',
      text: `Answer ${index + 1}. Head along the harbour and follow the signs to the next viewpoint; it takes about twenty minutes.`,
    }),
  ]).flat();
}

/** Reads the scroll position, the range and the space kept below the conversation each frame. */
function useScrollReadout(frame: React.RefObject<HTMLDivElement | null>) {
  const [text, setText] = useState('');
  useEffect(() => {
    let id = 0;
    const read = () => {
      const viewport = frame.current?.querySelector<HTMLElement>(
        '.ui-chat-transcript__log .ui-scroll-region__viewport',
      );
      const spacer = frame.current?.querySelector<HTMLElement>('.ui-chat-transcript__spacer');
      if (viewport) {
        const end = viewport.scrollHeight - viewport.clientHeight;
        const next = `scroll ${Math.round(viewport.scrollTop)} of ${end} · space below ${Math.round(spacer?.offsetHeight ?? 0)}px`;
        setText((current) => (current === next ? current : next));
      }
      id = requestAnimationFrame(read);
    };
    id = requestAnimationFrame(read);
    return () => cancelAnimationFrame(id);
  }, [frame]);
  return text;
}

function ReplyScrollDemo({
  name,
  turns,
  height,
  virtualized = true,
  scrollMode = 'anchor',
}: {
  name: string;
  turns: number;
  height: number;
  virtualized?: boolean;
  scrollMode?: 'anchor' | 'follow';
}) {
  const controller = useChatController({
    send: steeringAnswer,
    currentUserId: readerId,
    assistantId: plannerId,
    initialMessages: history(turns),
  });
  const frame = useRef<HTMLDivElement>(null);
  const readout = useScrollReadout(frame);
  return (
    <Stack space="xs" data-lab-demo={name}>
      <div>
        <Button size="sm" onPress={() => controller.send({ text: 'A short one, please.' })}>
          Send, short reply
        </Button>{' '}
        <Button size="sm" onPress={() => controller.send({ text: 'Plan the walk.' })}>
          Send, medium reply
        </Button>{' '}
        <Button size="sm" onPress={() => controller.send({ text: 'The long version, please.' })}>
          Send, long reply
        </Button>{' '}
        <Button
          size="sm"
          isDisabled={!controller.isPending}
          onPress={() => controller.sendNow({ text: 'Actually, a short one.' })}
        >
          Steer now
        </Button>
      </div>
      <div ref={frame} style={{ height, maxWidth: 640 }}>
        <Chat
          {...controller.props}
          participants={assistantPeople}
          currentUserId={readerId}
          conversationId={`reply-scroll-${name}`}
          title="Island walks"
          preset="assistant"
          scrollMode={scrollMode}
          virtualized={virtualized}
          composer={{
            ...controller.props.composer,
            placeholder: 'Ask anything (say “short” or “long” to pick the reply)…',
          }}
        />
      </div>
      <output data-lab-output={`${name}-scroll`} style={{ fontVariantNumeric: 'tabular-nums' }}>
        {readout}
      </output>
    </Stack>
  );
}

mountLab(
  <>
    <LabSection
      title="Reply to an idle chat"
      description="The chat starts at the bottom of earlier turns. Send a message (type, or use the buttons above it): it glides up to the top of the view, speeding up, cruising and slowing to a stop, and leaves blank space below for the answer, which fills it as it streams. The readout under each chat shows the scroll position, the furthest it can go and the space kept below the conversation."
    >
      <StateMatrix
        axes={{ reply: ['virtualized', 'plain'] as const }}
        render={({ reply }) => (
          <ReplyScrollDemo
            name={`idle-${reply}`}
            turns={8}
            height={480}
            virtualized={reply === 'virtualized'}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Scroll up, then back down"
      description="Send a message, then scroll up while the answer streams, or once it is done, and scroll back down: the view stops where the conversation ends instead of in the blank space, and the space below shrinks as you scroll up. Scrolling up during the glide stops it where you are. Back at the very end, the view follows the reply again."
    >
      <ReplyScrollDemo name="scroll-back" turns={8} height={420} />
    </LabSection>
    <LabSection
      title="Steering and queued replies"
      description="Send, long reply, then while it streams press Steer now: the reply goes on without stopping, your new message goes into it at once (the assistant notes it in a new reply below it), and the view does not scroll up. Or send another message while it streams: it waits in the queue and, when the reply finishes and it goes out by itself, it glides to the top like any message sent to an idle chat."
    >
      <ReplyScrollDemo name="mid-session" turns={6} height={420} />
    </LabSection>
    <LabSection
      title="Reply taller than the view"
      description="Send, long reply: your message glides to the top, the answer fills the space below it, and once it fills the view the view follows it down as it streams. Scroll up to stop the following; scroll back to the end to pick it up again."
    >
      <ReplyScrollDemo name="long-reply" turns={4} height={360} />
    </LabSection>
    <LabSection
      title="Short history and a short view"
      description="A first exchange in a chat that does not fill the view yet, and a short view where the glide is brief. Send twice in a row (the second waits in the queue): each reply glides to the top once it is sent."
    >
      <StateMatrix
        axes={{ start: ['first turn', 'short view'] as const }}
        render={({ start }) =>
          start === 'first turn' ? (
            <ReplyScrollDemo name="first-turn" turns={1} height={420} />
          ) : (
            <ReplyScrollDemo name="short-view" turns={6} height={260} />
          )
        }
      />
    </LabSection>
    <LabSection
      title="Following, for comparison"
      description="scrollMode follow: the view stays at the bottom and follows the answer, with no space kept below. A reader's reduced-motion setting makes the anchoring glide a jump."
    >
      <ReplyScrollDemo name="follow" turns={8} height={420} scrollMode="follow" />
    </LabSection>
  </>,
);
