// The approval picker alone, held by a host, and in a controller's chat whose assistant asks for
// approval unless the level approves for the reader.

import { useState } from 'react';
import {
  Chat,
  type ChatApprovalLevel,
  ChatApprovalPicker,
  type ChatApprovalPickerProps,
  useChatController,
} from '../../src/components/chat/index.js';
import { Stack } from '../../src/components/layout/layout.js';
import { MessageComposer } from '../../src/components/message-composer/index.js';
import { EditGlyph, HandRaisedGlyph, LockGlyph, SparklesGlyph } from '../../src/core/glyphs.js';
import { agents } from './chat-controller-agents.js';
import { assistantPeople, plannerId, readerId } from './chat-samples.js';
import { LabSection, StateMatrix } from './chrome/index.js';
import { LabReadout, useLabLog } from './lab-output.js';

const labLevels: readonly ChatApprovalLevel[] = [
  {
    id: 'ask',
    label: 'Ask first',
    description: 'Asks before each change',
    icon: HandRaisedGlyph,
  },
  {
    id: 'edits',
    label: 'Edit freely',
    description: 'Changes drafts, asks before deleting',
    icon: EditGlyph,
  },
  {
    id: 'auto',
    label: 'Automatic',
    description: 'Does everything without asking',
    icon: SparklesGlyph,
    autoApproves: true,
  },
  {
    id: 'admin',
    label: 'Full access',
    icon: LockGlyph,
    isDisabled: true,
    disabledReason: 'Only an owner can allow this',
  },
];

const states = ['first level', 'chosen level', 'unavailable level', 'disabled'] as const;

const stateProps: Record<(typeof states)[number], Partial<ChatApprovalPickerProps>> = {
  'first level': {},
  'chosen level': { defaultLevel: 'auto' },
  'unavailable level': { defaultLevel: 'admin' },
  disabled: { defaultLevel: 'edits', isDisabled: true },
};

/** The host holds the level and prints every one the picker reported. */
function ControlledDemo() {
  const [level, setLevel] = useState('ask');
  const { add: report, output } = useLabLog('reported', {
    label: 'Reported',
    limit: 4,
    empty: 'nothing yet',
  });
  return (
    <Stack space="sm" align="start" data-lab-demo="controlled">
      <ChatApprovalPicker
        levels={labLevels}
        level={level}
        onLevelChange={(id) => {
          setLevel(id);
          report(id);
        }}
      />
      <LabReadout name="level" label="Level" value={level} />
      {output}
    </Stack>
  );
}

/** The picker among a composer's tools, compact on a narrow composer. */
function ComposerDemo() {
  return (
    <Stack space="sm" data-lab-demo="composer">
      <MessageComposer
        placeholder="Ask anything…"
        startControls={<ChatApprovalPicker levels={labLevels} />}
      />
      <div style={{ width: 220 }}>
        <MessageComposer
          aria-label="Narrow composer"
          placeholder="Ask…"
          startControls={<ChatApprovalPicker levels={labLevels} />}
        />
      </div>
    </Stack>
  );
}

/** A controller's chat: its composer shows the picker, and Automatic approves for the reader. */
function ControllerDemo() {
  const controller = useChatController({
    send: agents['approval-awaited'],
    currentUserId: readerId,
    assistantId: plannerId,
    approvalLevels: labLevels,
  });
  return (
    <Stack space="sm" data-lab-demo="controller">
      <LabReadout name="in-force" label="In force" value={controller.approvalLevel ?? 'none'} />
      <div style={{ height: 520 }}>
        <Chat
          {...controller.props}
          preset="assistant"
          aria-label="Conversation with approvals"
          participants={assistantPeople}
          currentUserId={readerId}
          conversationId="lab-approval"
          composer={{ ...controller.props.composer, placeholder: 'Ask to tidy the drafts' }}
        />
      </div>
    </Stack>
  );
}

export function ChatApprovalPickerCases() {
  return (
    <div data-lab-family="chat-approval-picker">
      <LabSection
        title="States"
        description="The trigger shows the level in force with its icon. Open a picker: the levels follow under Approval, each with what the assistant does on its own; Full access is unavailable with its reason (the arrow keys reach it, but it cannot be chosen). The first picker starts at the first available level; the third keeps the unavailable level the host chose. A disabled picker does not open."
      >
        <StateMatrix
          axes={{ state: states }}
          render={({ state }) => <ChatApprovalPicker levels={labLevels} {...stateProps[state]} />}
        />
      </LabSection>
      <LabSection
        title="Controlled"
        description="The host holds the level (level, onLevelChange) and prints every level the picker reported. Choosing the level in force reports nothing."
      >
        <ControlledDemo />
      </LabSection>
      <LabSection
        title="In a composer"
        description="The picker sits among the composer's start controls. On a composer too narrow for its controls it keeps the level's name and drops its chevron."
      >
        <ComposerDemo />
      </LabSection>
      <LabSection
        title="With a chat controller"
        description="useChatController({ approvalLevels }) puts the picker in the chat's composer and keeps the level. Send a message: at Ask first the assistant waits for your approval; choose Automatic first and the controller approves the call for you, so the reply finishes on its own."
      >
        <ControllerDemo />
      </LabSection>
    </div>
  );
}
