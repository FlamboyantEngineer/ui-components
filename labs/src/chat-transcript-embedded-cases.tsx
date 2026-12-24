import {
  ChatMessage,
  ChatTranscript,
  type ChatTranscriptPresentation,
} from '../../src/components/chat-transcript/index.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../src/components/tabs/tabs.js';
import { at, getNow, helper } from './chat-transcript-message-samples.js';
import { LabSection, StateMatrix } from './chrome/index.js';
import { maria } from './people-samples.js';

const widths = { narrow: 320, wide: 560 } as const;
const presentations = [
  'embedded',
  'framed',
] as const satisfies readonly ChatTranscriptPresentation[];

const replies = [
  'The ridge trail reopened this morning.',
  'The lower bridge is still closed, so start from the north car park.',
  'Allow three hours there and back, with a stop at the lookout.',
  'Bring water: the spring at the halfway hut is dry this month.',
];

/** A panel with tabs, as a host draws it, holding a conversation on its own surface. */
function PanelConversation({
  width,
  presentation,
}: {
  width: keyof typeof widths;
  presentation: ChatTranscriptPresentation;
}) {
  const name = `${presentation}-${width}`;
  return (
    <div
      style={{
        width: widths[width],
        border: '1px solid var(--ref-border)',
        borderRadius: 'var(--ref-radius)',
        background: 'var(--ref-surface)',
      }}
    >
      <Tabs defaultSelectedKey="conversation">
        <TabsList aria-label={`Panel ${name}`}>
          <TabsTrigger id="conversation">Conversation</TabsTrigger>
          <TabsTrigger id="notes">Notes</TabsTrigger>
        </TabsList>
        <TabsContent id="conversation">
          <div style={{ height: 280 }}>
            <ChatTranscript
              aria-label={`Conversation in a ${width} panel, ${presentation}`}
              presentation={presentation}
              data-lab-transcript={name}
            >
              <ChatMessage
                id={`${name}-ask`}
                origin="sent"
                author={maria}
                time={at(20, 9, 50)}
                getNow={getNow}
              >
                Is the ridge trail open?
              </ChatMessage>
              {replies.map((reply, index) => (
                <ChatMessage
                  key={reply}
                  id={`${name}-reply-${index + 1}`}
                  author={helper}
                  time={at(20, 9, 51 + index)}
                  getNow={getNow}
                >
                  {reply}
                </ChatMessage>
              ))}
            </ChatTranscript>
          </div>
        </TabsContent>
        <TabsContent id="notes">Notes for the trip.</TabsContent>
      </Tabs>
    </div>
  );
}

/** The transcript on a host's panel (the default) and framed on its own canvas, narrow and wide. */
export function ChatTranscriptEmbeddedCases() {
  return (
    <LabSection
      title="Frame"
      description="By default (presentation embedded) the transcript draws no frame, so its messages render directly on the panel's surface; presentation framed gives it its own bordered, rounded canvas. The messages keep their padding, and the log still scrolls, follows the latest message, moves by keyboard and offers Jump to latest when scrolled away."
    >
      <StateMatrix
        axes={{ width: ['narrow', 'wide'], presentation: presentations }}
        render={({ width, presentation }) => (
          <PanelConversation width={width} presentation={presentation} />
        )}
      />
    </LabSection>
  );
}
