import { Button } from '../../src/components/button/button.js';
import { Chat, type ChatMessageData, useChatController } from '../../src/components/chat/index.js';
import { DockPanel, DockPanelPane } from '../../src/components/dock-panel/dock-panel.js';
import { Drawer, DrawerTrigger } from '../../src/components/drawer/drawer.js';
import { Popover, PopoverTrigger } from '../../src/components/popover/popover.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../src/components/tabs/tabs.js';
import { HelpGlyph } from '../../src/core/glyphs.js';
import { agents } from './chat-agent.js';
import { assistantPeople, getLabNow, plannerId, readerId, textMessage } from './chat-samples.js';
import { LabSection } from './chrome/index.js';

/** A trip planner whose conversation outlives the surface it is shown in. */
function useSurfaceAssistant(initialMessages?: readonly ChatMessageData[]) {
  return useChatController({
    send: agents.answer,
    currentUserId: readerId,
    assistantId: plannerId,
    initialMessages,
  });
}

const emptyHint = <p>Ask about trains, weather or where to eat.</p>;

function DrawerDemo() {
  const controller = useSurfaceAssistant();
  return (
    <DrawerTrigger>
      <Button size="sm">Open the trip planner</Button>
      <Drawer title="Trip planner" size="md" showCloseButton data-lab-surface="drawer">
        <div style={{ height: 'calc(100vh - 140px)' }}>
          <Chat
            {...controller.props}
            aria-label="Conversation with the trip planner"
            participants={assistantPeople}
            currentUserId={readerId}
            emptyState={emptyHint}
            composer={{ ...controller.props.composer, placeholder: 'Ask the trip planner…' }}
          />
        </div>
      </Drawer>
    </DrawerTrigger>
  );
}

function LauncherDemo() {
  const controller = useSurfaceAssistant();
  return (
    <div
      data-lab-demo="launcher"
      style={{ position: 'relative', height: 120, border: '1px dashed', borderRadius: 8 }}
    >
      <div style={{ position: 'absolute', insetInlineEnd: 16, insetBlockEnd: 16 }}>
        <PopoverTrigger>
          <Button icon={HelpGlyph} label="Chat with the trip planner" variant="primary" />
          <Popover aria-label="Trip planner" placement="top end" data-lab-surface="popover">
            <div style={{ width: 290, height: 460 }}>
              <Chat
                {...controller.props}
                aria-label="Conversation with the trip planner"
                participants={assistantPeople}
                currentUserId={readerId}
                emptyState={emptyHint}
                scrollMode="follow"
                composer={{ ...controller.props.composer, placeholder: 'Ask the trip planner…' }}
              />
            </div>
          </Popover>
        </PopoverTrigger>
      </div>
    </div>
  );
}

function TabDemo() {
  const controller = useSurfaceAssistant();
  return (
    <div
      data-lab-demo="tab"
      style={{
        maxWidth: 560,
        border: '1px solid var(--ref-border)',
        borderRadius: 'var(--ref-radius)',
        background: 'var(--ref-surface)',
      }}
    >
      <Tabs defaultSelectedKey="planner">
        <TabsList aria-label="Side panel">
          <TabsTrigger id="planner">Trip planner</TabsTrigger>
          <TabsTrigger id="notes">Notes</TabsTrigger>
        </TabsList>
        <TabsContent id="planner">
          <div style={{ height: 380, padding: '0 8px 8px' }}>
            <Chat
              {...controller.props}
              aria-label="Conversation with the trip planner in a tab"
              participants={assistantPeople}
              currentUserId={readerId}
              emptyState={emptyHint}
              presentation="embedded"
              composer={{ ...controller.props.composer, placeholder: 'Ask the trip planner…' }}
            />
          </div>
        </TabsContent>
        <TabsContent id="notes">Notes for the trip.</TabsContent>
      </Tabs>
    </div>
  );
}

const dockMessages = [
  textMessage({
    id: 'docked-question',
    authorId: readerId,
    time: '2026-04-20T09:00:00',
    text: 'Can you help me plan the weekend without a car?',
  }),
  textMessage({
    id: 'docked-answer',
    authorId: plannerId,
    time: '2026-04-20T09:01:00',
    text: [
      '**Saturday in Alfama**',
      'Start at the castle before the crowds. Walk downhill through Alfama and stop at the Santa Luzia viewpoint before lunch.',
      'Leave the afternoon free for the narrow streets below the cathedral. The walk back to the river is mostly downhill.',
      '**Sunday in Belém**',
      'Take the tram from the city center in the morning. Get off near the monastery, then walk to the waterfront and stop for a pastry on the way back.',
      'Check the return timetable before dinner. If the tram is full, the train from Belém also runs back toward the center.',
    ].join('\n\n'),
  }),
];

function DockPanelDemo() {
  const controller = useSurfaceAssistant(dockMessages);
  return (
    <div
      style={{
        display: 'flex',
        height: 420,
        maxWidth: 880,
        border: '1px solid var(--ref-border)',
      }}
    >
      <div style={{ flex: '1 1 0', minWidth: 0, padding: 16, overflow: 'auto' }}>
        <h3 style={{ marginTop: 0 }}>Weekend itinerary</h3>
        <ul>
          <li>Explore Alfama and visit the castle on Saturday.</li>
          <li>Take the tram to Belém on Sunday.</li>
        </ul>
      </div>
      <DockPanel
        label="Trip tools"
        defaultSize={360}
        minSize={260}
        minMainSize={200}
        overlayBelow={480}
      >
        <DockPanelPane id="planner" label="Trip planner" icon={HelpGlyph}>
          <Chat
            {...controller.props}
            aria-label="Conversation with the docked trip planner"
            participants={assistantPeople}
            currentUserId={readerId}
            getNow={getLabNow}
            composer={{ ...controller.props.composer, placeholder: 'Ask the trip planner…' }}
          />
        </DockPanelPane>
      </DockPanel>
    </div>
  );
}

export function ChatSurfaceCases() {
  return (
    <LabSection
      title="Surfaces"
      description="The trip planner opens in a side drawer or from a floating popover button. Each conversation lives in the host's controller, so closing the surface keeps it. The small launcher follows the latest message. The tab uses presentation embedded, and the Dock Panel applies its compact chat layout automatically. Drag the separator to resize the planner, or scroll up in the conversation to try Jump to latest."
    >
      <DrawerDemo />
      <LauncherDemo />
      <TabDemo />
      <DockPanelDemo />
    </LabSection>
  );
}
