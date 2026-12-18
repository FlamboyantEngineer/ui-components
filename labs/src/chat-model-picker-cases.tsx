import { useState } from 'react';
import {
  ChatModelPicker,
  type ChatModelPickerPart,
  type ChatModelPickerProps,
} from '../../src/components/chat/index.js';
import { Stack } from '../../src/components/layout/layout.js';
import { MessageComposer } from '../../src/components/message-composer/index.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import { Switch } from '../../src/components/switch/switch.js';
import {
  labCustomEfforts,
  labCustomModels,
  labEffortInfo,
  labEfforts,
  labModels,
  labMoreModelsInfo,
  labSteppedEfforts,
  labSteppedModels,
} from './chat-model-samples.js';
import { LabSection, StateMatrix } from './chrome/index.js';

const states = ['with efforts', 'without efforts', 'model without effort', 'disabled'] as const;

const stateProps: Record<(typeof states)[number], Partial<ChatModelPickerProps>> = {
  'with efforts': { defaultModel: 'balanced', defaultEffort: 'high' },
  'without efforts': { defaultModel: 'balanced', efforts: undefined },
  'model without effort': { defaultModel: 'classic' },
  disabled: { defaultModel: 'deep', isDisabled: true },
};

const partOrders: readonly (readonly ChatModelPickerPart[])[] = [
  ['models', 'effort', 'more'],
  ['effort', 'models', 'more'],
  ['more', 'models', 'effort'],
];
const orderNames = partOrders.map((parts) => parts.join(', '));

/** The picker in the submenus style, the default in an assistant chat, with its parts reordered. */
function SubmenusDemo({ effortDisplay }: Pick<ChatModelPickerProps, 'effortDisplay'>) {
  const [order, setOrder] = useState('models, effort, more');
  return (
    <Stack space="sm" align="start" data-lab-demo={`submenus-${effortDisplay ?? 'menu'}`}>
      <SegmentedChoice
        aria-label="Order of the parts"
        sizing="content"
        options={orderNames.map((name) => ({ id: name, label: name }))}
        value={order}
        onChange={(value) => setOrder(String(value))}
      />
      <ChatModelPicker
        models={labModels}
        efforts={labEfforts}
        defaultModel="balanced"
        menuStyle="submenus"
        effortDisplay={effortDisplay}
        order={partOrders[orderNames.indexOf(order)]}
        effortInfo={labEffortInfo}
        moreModelsInfo={labMoreModelsInfo}
      />
    </Stack>
  );
}

interface SteppedSliderDemoProps {
  demo: string;
  models: ChatModelPickerProps['models'];
  efforts: NonNullable<ChatModelPickerProps['efforts']>;
}

/** Effort steps on the slider with an Animate switch; the efforts set their own fills. */
function SteppedSliderDemo({ demo, models, efforts }: SteppedSliderDemoProps) {
  const [animated, setAnimated] = useState(true);
  return (
    <Stack space="sm" align="start" data-lab-demo={demo}>
      <Switch isSelected={animated} onChange={setAnimated}>
        Animate
      </Switch>
      <ChatModelPicker
        models={models}
        efforts={efforts}
        menuStyle="submenus"
        effortDisplay="slider"
        effortInfo={labEffortInfo}
        animated={animated}
      />
    </Stack>
  );
}

/** The host holds the model and effort and prints them, with every value the picker reported. */
function ControlledDemo() {
  const [model, setModel] = useState('swift');
  const [effort, setEffort] = useState('low');
  const [reports, setReports] = useState<string[]>([]);
  const [decline, setDecline] = useState(false);
  const report = (line: string) => setReports((lines) => [...lines.slice(-3), line]);
  return (
    <Stack space="sm" align="start" data-lab-demo="controlled">
      <Switch isSelected={decline} onChange={setDecline}>
        Decline model changes
      </Switch>
      <ChatModelPicker
        models={labModels}
        efforts={labEfforts}
        model={model}
        effort={effort}
        onModelChange={(id) => {
          if (!decline) setModel(id);
          report(`model ${id}`);
        }}
        onEffortChange={(id) => {
          setEffort(id);
          report(`effort ${id}`);
        }}
      />
      <p>
        Model: <output data-lab-output="model">{model}</output>
        {' · '}
        Effort: <output data-lab-output="effort">{effort}</output>
        {' · '}
        Reported: <output data-lab-output="reported">{reports.join(', ') || 'nothing yet'}</output>
      </p>
    </Stack>
  );
}

/** The picker among a composer's tools, where it usually sits. */
function ComposerDemo() {
  const [sent, setSent] = useState('nothing yet');
  const [model, setModel] = useState('balanced');
  return (
    <Stack space="sm" data-lab-demo="composer">
      <MessageComposer
        placeholder="Ask anything…"
        onSubmit={(text) => setSent(`“${text}” to ${model}`)}
        endControls={
          <ChatModelPicker
            models={labModels}
            efforts={labEfforts}
            model={model}
            onModelChange={setModel}
          />
        }
      />
      <p>
        Sent: <output data-lab-output="sent">{sent}</output>
      </p>
    </Stack>
  );
}

/** A composer the host disables a moment after the reader asks, so its picker's menu can be open. */
function DisablingDemo() {
  const [isDisabled, setDisabled] = useState(false);
  const [model, setModel] = useState('balanced');
  return (
    <Stack space="sm" align="start" data-lab-demo="disabling">
      <button
        type="button"
        onClick={() => {
          setDisabled(false);
          setTimeout(() => setDisabled(true), 2000);
        }}
      >
        Disable the composer in 2 seconds
      </button>
      <button type="button" onClick={() => setDisabled(false)}>
        Enable it
      </button>
      <MessageComposer
        placeholder="Ask anything…"
        isDisabled={isDisabled}
        endControls={
          <ChatModelPicker
            models={labModels}
            efforts={labEfforts}
            model={model}
            onModelChange={setModel}
          />
        }
      />
      <p>
        Model: <output data-lab-output="disabling-model">{model}</output>
      </p>
    </Stack>
  );
}

export function ChatModelPickerCases() {
  return (
    <div data-lab-family="chat-model-picker">
      <LabSection
        title="States"
        description="The trigger shows the model, and its effort while the model takes one; the first picker starts at Balanced with the high effort (defaultModel, defaultEffort). Open a picker: the models come first, each with a description, Deep with a New chip; the efforts the chosen model takes follow, Medium with a Recommended chip and High with a usage warning; More models opens Classic and Max, in preview, unavailable with its reason (the arrow keys reach it, but it cannot be chosen). Swift takes low and medium, Deep medium and high, Balanced every effort and Classic none, so its menu has no efforts. Without efforts no model takes one. A disabled picker does not open."
      >
        <StateMatrix
          axes={{ state: states }}
          render={({ state }) => (
            <ChatModelPicker models={labModels} efforts={labEfforts} {...stateProps[state]} />
          )}
        />
      </LabSection>
      <LabSection
        title="Assistant style"
        description='menuStyle="submenus", the default in an assistant chat: the common models come alone, then an Effort item showing the current effort, whose submenu leads with info text and lists the efforts with their chips, then More models. Change the order of the three parts with the control.'
      >
        <SubmenusDemo />
      </LabSection>
      <LabSection
        title="Effort slider"
        description='effortDisplay="slider": the effort is a slider with a step per effort the model takes, in the menu&apos;s popover. It sits below the menu, or above it when the effort comes first. Tab moves between the menu and the slider; the arrow keys move the thumb without closing the menu. Choose Classic, which takes no effort, and the slider goes.'
      >
        <SubmenusDemo effortDisplay="slider" />
      </LabSection>
      <LabSection
        title="Effort steps"
        description='Six efforts, a dot at every step. Max sets sliderFill="gradient", a blue-to-purple fill; Ultra sets sliderFill="sparkles", the same gradient with sparkles floating in it and no dots. Turn Animate off (animated={false}) and the sparkles stay still, as they do when the reader asks for reduced motion.'
      >
        <SteppedSliderDemo
          demo="stepped-slider"
          models={labSteppedModels}
          efforts={labSteppedEfforts}
        />
      </LabSection>
      <LabSection
        title="Custom steps"
        description="The host names the steps, sets how many there are and their order; any step may set a sliderFill. Here four steps, Read with the gradient and Study, the third, with sparkles."
      >
        <SteppedSliderDemo
          demo="custom-steps"
          models={labCustomModels}
          efforts={labCustomEfforts}
        />
      </LabSection>
      <LabSection
        title="Remembered choice"
        description="With persistKey, the picker keeps the model and effort you choose in the provider storage. Choose some, then reload the page: the picker comes back with your choice."
      >
        <div data-lab-demo="persisted">
          <ChatModelPicker
            models={labModels}
            efforts={labEfforts}
            persistKey="lab-chat-model-picker"
          />
        </div>
      </LabSection>
      <LabSection
        title="Controlled"
        description="Start with Swift at low effort. Turn on Decline model changes and choose Deep. The host receives the model request and keeps the current effort. Turn the switch off and choose Deep again. Once the host accepts, the picker reports high effort."
      >
        <ControlledDemo />
      </LabSection>
      <LabSection
        title="In a composer"
        description="Passed as a composer's toolbar, the picker sits with its tools beside the send button; the host reads the model when the message is sent."
      >
        <ComposerDemo />
      </LabSection>
      <LabSection
        title="Disabled while open"
        description="Press Disable the composer in 2 seconds, then open the picker: when the composer becomes disabled the menu closes and its models choose nothing. Enable it again: the menu stays closed until you open it."
      >
        <DisablingDemo />
      </LabSection>
    </div>
  );
}
