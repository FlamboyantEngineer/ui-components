import { useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  ChatQuestion,
  type ChatQuestionAnswer,
  type ChatQuestionAnsweredMark,
  type ChatQuestionItem,
  type ChatQuestionStatus,
} from '../../src/components/chat/index.js';
import {
  databaseQuestion,
  featuresQuestion,
  layoutQuestion,
  listQuestion,
  longAnswers,
  longQuestion,
  markdownQuestion,
  nameQuestion,
  servingsQuestion,
  setupAnswers,
  setupQuestions,
  syncAnswers,
  syncNameQuestion,
  syncQuestion,
  toppingsQuestion,
  tripQuestions,
} from './chat-question-samples.js';
import { LabSection, StateMatrix } from './chrome/index.js';

const statuses = [
  'pending',
  'answered',
  'dismissed',
] as const satisfies readonly ChatQuestionStatus[];

const counts = { one: [databaseQuestion], several: setupQuestions } as const;

const modeQuestions: Record<'single' | 'multiple' | 'none', ChatQuestionItem> = {
  single: { ...servingsQuestion, allowsOther: false },
  multiple: { ...toppingsQuestion, allowsOther: false },
  none: { ...nameQuestion, question: 'What should the soup be called?' },
};

/** How long the asynchronous host takes to answer a request. */
const hostDelay = 1200;

/** A card that writes what it submitted under itself, as a caller would record it. */
function Recorded({
  name,
  questions,
  answeredMark,
}: {
  name: string;
  questions: ChatQuestionItem[];
  answeredMark?: ChatQuestionAnsweredMark;
}) {
  const [record, setRecord] = useState('');
  return (
    <div>
      <ChatQuestion
        id={`ask-${name}`}
        questions={questions}
        status="pending"
        onSubmit={(answers) => setRecord(JSON.stringify(answers))}
        answeredMark={answeredMark}
        data-lab-demo={name}
      />
      <p data-lab-record={name}>{record}</p>
    </div>
  );
}

/**
 * A card whose host withdraws an option after the reader may have chosen it: a draft that held
 * Croutons keeps its other choices and submits without it.
 */
function RevisedCard() {
  const [isWithdrawn, setWithdrawn] = useState(false);
  const [record, setRecord] = useState('');
  const question: ChatQuestionItem = {
    ...toppingsQuestion,
    options: toppingsQuestion.options.filter((option) => !isWithdrawn || option.id !== 'croutons'),
  };
  return (
    <div>
      <ChatQuestion
        id="ask-revised"
        questions={[question]}
        status="pending"
        onSubmit={(answers) => setRecord(JSON.stringify(answers))}
        data-lab-demo="revised"
      />
      <Button isDisabled={isWithdrawn} onPress={() => setWithdrawn(true)}>
        Withdraw Croutons
      </Button>
      <p data-lab-record="revised">{record}</p>
    </div>
  );
}

function ChangingQuestions() {
  const [questions, setQuestions] = useState([databaseQuestion, nameQuestion]);
  return (
    <div data-lab-demo="changing">
      <Button onPress={() => setQuestions((items) => items.toReversed())}>Reverse questions</Button>
      <Button onPress={() => setQuestions([databaseQuestion])}>Keep Database only</Button>
      <Button onPress={() => setQuestions([])}>Withdraw all questions</Button>
      <Button onPress={() => setQuestions([databaseQuestion, nameQuestion])}>
        Restore questions
      </Button>
      <Recorded name="changing-card" questions={questions} />
    </div>
  );
}

function wait(milliseconds: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

/**
 * A host that takes a moment to accept the answers: it refuses the first attempt, so the card keeps
 * every answer and shows why, and accepts the retry, settling the card. Dismiss is accepted after
 * the same moment.
 */
function AsyncCard() {
  const [status, setStatus] = useState<ChatQuestionStatus>('pending');
  const [answers, setAnswers] = useState<ChatQuestionAnswer[]>([]);
  const [record, setRecord] = useState('');
  const attempts = useRef(0);
  return (
    <div>
      <ChatQuestion
        id="ask-async"
        questions={[databaseQuestion, nameQuestion]}
        status={status}
        answers={answers}
        onSubmit={async (given) => {
          attempts.current += 1;
          const attempt = attempts.current;
          setRecord(`Attempt ${attempt} sent`);
          await wait(hostDelay);
          if (attempt === 1) {
            setRecord('Attempt 1 refused');
            throw new Error('The helper did not receive the answers. Try again.');
          }
          setRecord(`Attempt ${attempt} accepted`);
          setAnswers(given);
          setStatus('answered');
        }}
        onDismiss={async () => {
          await wait(hostDelay);
          setStatus('dismissed');
        }}
        data-lab-demo="async"
      />
      <p data-lab-record="async">{record}</p>
    </div>
  );
}

/**
 * A host that never answers: Withdraw takes the card out of pending while its answers are still
 * sent, and Reopen puts the same card, with the same id, back. The card sends again at once.
 */
function ReopenedCard() {
  const [status, setStatus] = useState<ChatQuestionStatus>('pending');
  const [sent, setSent] = useState(0);
  return (
    <div>
      <ChatQuestion
        id="ask-reopened"
        questions={[nameQuestion]}
        status={status}
        onSubmit={() => {
          setSent((count) => count + 1);
          return new Promise<void>(() => {});
        }}
        data-lab-demo="reopened"
      />
      <p data-lab-record="reopened">{`Sent ${sent}`}</p>
      <Button size="sm" isDisabled={status !== 'pending'} onPress={() => setStatus('dismissed')}>
        Withdraw
      </Button>
      <Button size="sm" isDisabled={status === 'pending'} onPress={() => setStatus('pending')}>
        Reopen
      </Button>
    </div>
  );
}

/**
 * A conversation's view of a card: Submit and Dismiss settle it, the submitted answers show
 * below, and Ask again puts a fresh card back.
 */
function InteractiveCard() {
  const [status, setStatus] = useState<ChatQuestionStatus>('pending');
  const [answers, setAnswers] = useState<ChatQuestionAnswer[]>([]);
  const [round, setRound] = useState(1);
  return (
    <div>
      <ChatQuestion
        key={round}
        id={`ask-interactive-${round}`}
        questions={setupQuestions}
        status={status}
        answers={answers}
        onSubmit={(given) => {
          setAnswers(given);
          setStatus('answered');
        }}
        onDismiss={() => setStatus('dismissed')}
        data-lab-demo="interactive"
      />
      <pre data-lab-output="interactive">
        {status === 'answered' ? JSON.stringify(answers, null, 2) : status}
      </pre>
      <Button
        size="sm"
        isDisabled={status === 'pending'}
        onPress={() => {
          setStatus('pending');
          setAnswers([]);
          setRound((value) => value + 1);
        }}
      >
        Ask again
      </Button>
    </div>
  );
}

export function ChatQuestionCases() {
  return (
    <div data-lab-family="chat-question">
      <LabSection
        title="Statuses"
        description="One question and three asked one at a time, pending, answered (each question over the options chosen, or the words given, in checked rows) and dismissed. A pending card announces itself once to assistive technology."
      >
        <StateMatrix
          axes={{ questions: ['one', 'several'] as const, status: statuses }}
          render={({ questions, status }) => (
            <ChatQuestion
              id={`ask-${questions}-${status}`}
              questions={counts[questions]}
              status={status}
              answers={questions === 'one' ? setupAnswers.slice(0, 1) : setupAnswers}
              onSubmit={() => {}}
              onDismiss={() => {}}
            />
          )}
        />
      </LabSection>
      <LabSection
        title="Selection modes"
        description="One option as radios, any options as checkboxes, or free text only. Submit is unavailable, with a hint, until the question has an answer; Enter in the text field submits."
      >
        <StateMatrix
          axes={{ selectionMode: ['single', 'multiple', 'none'] as const }}
          render={({ selectionMode }) => (
            <ChatQuestion
              id={`ask-mode-${selectionMode}`}
              questions={[modeQuestions[selectionMode]]}
              status="pending"
              onSubmit={() => {}}
            />
          )}
        />
      </LabSection>
      <LabSection
        title="Recommended option and Other"
        description="Options with descriptions, a Recommended badge, and Other with a field for the reader's own words. Pressing Other focuses its field; an arrow key that moves onto it keeps walking the radios. Submitted answers show under each card."
      >
        <Recorded name="other-single" questions={[servingsQuestion]} />
        <Recorded name="other-multiple" questions={[toppingsQuestion]} />
      </LabSection>
      <LabSection
        title="Rich text"
        description="Questions and option descriptions are Markdown: the opening sentence is the question's title and names its choices; the lists, links and code after it describe the question. Raw HTML stays text. The answered summary and the dismissed card keep the title."
      >
        <StateMatrix
          axes={{ status: statuses }}
          render={({ status }) => (
            <ChatQuestion
              id={`ask-rich-${status}`}
              questions={[syncQuestion]}
              status={status}
              answers={syncAnswers}
              onSubmit={() => {}}
              onDismiss={() => {}}
              data-lab-demo={`rich-${status}`}
            />
          )}
        />
        <Recorded name="rich-text" questions={[syncNameQuestion]} />
      </LabSection>
      <LabSection
        title="Long questions"
        description="A title that runs over several lines, one that opens with a heading and goes on with a table, a quote and code, and one that opens with a list, so the whole list is its title. Titles stay one step above the chat's text, in full and narrow cards."
      >
        <StateMatrix
          axes={{ status: statuses }}
          render={({ status }) => (
            <ChatQuestion
              id={`ask-long-${status}`}
              questions={[longQuestion, markdownQuestion, listQuestion]}
              status={status}
              answers={longAnswers}
              onSubmit={() => {}}
              onDismiss={() => {}}
              data-lab-demo={`long-${status}`}
            />
          )}
        />
        <Recorded name="long-markdown" questions={[markdownQuestion]} />
        <Recorded name="long-list" questions={[listQuestion]} />
        <div style={{ maxWidth: 360 }}>
          <Recorded name="long-narrow" questions={[longQuestion]} />
        </div>
      </LabSection>
      <LabSection
        title="Previews"
        description="Focus an option to read its preview. When focus leaves the options, the first selection with nonblank Markdown supplies the preview."
      >
        <Recorded name="preview-code" questions={[databaseQuestion]} />
        <Recorded name="preview-markdown" questions={[layoutQuestion]} />
      </LabSection>
      <LabSection
        title="Several questions"
        description="Three questions asked one at a time behind tabs, with the counter at the end of their row. Press any tab, answered or not, to show its question (focus stays on the tab, and the arrow keys move between tabs); Back and Next step as before, Next waiting for an answer, and move focus to the answer. Enter in a text field steps on or submits. An answered question's tab shows a check."
      >
        <Recorded name="stepped" questions={[databaseQuestion, featuresQuestion, nameQuestion]} />
      </LabSection>
      <LabSection
        title="Answered marks"
        description="answeredMark chooses how an answered question's tab shows it: icon (the default) draws a check before the label; style draws nothing, leaving data-answered to the stylesheet, which colors the tab here. Either way the tab is described as Answered."
      >
        <Recorded name="mark-icon" questions={setupQuestions} />
        <Recorded name="mark-style" questions={setupQuestions} answeredMark="style" />
      </LabSection>
      <LabSection
        title="Many questions"
        description="Seven questions in a narrow card: the tabs scroll, with buttons at an edge that hides tabs, and the selected tab stays in view."
      >
        <div style={{ maxWidth: 360 }}>
          <Recorded name="many" questions={tripQuestions} />
        </div>
      </LabSection>
      <LabSection
        title="Changing options"
        description="The host withdraws an option the reader may have chosen. Choose Croutons and another topping, then Withdraw Croutons: the card keeps the other choice and submits without the withdrawn one, and a draft left with no choice is no longer answered."
      >
        <RevisedCard />
      </LabSection>
      <LabSection
        title="Changing questions"
        description="Enter a name and reverse the questions. The same answer stays in view. Keep Database only to switch to the remaining question, or withdraw all questions to hide Submit."
      >
        <ChangingQuestions />
      </LabSection>
      <LabSection
        title="Interactive"
        description="Answer or dismiss the card: it collapses to its summary and the submitted answers show below. Ask again brings a fresh card."
      >
        <InteractiveCard />
      </LabSection>
      <LabSection
        title="Asynchronous answers"
        description="The host takes a moment to accept: the card is locked and Submit (or Dismiss) shows its spinner meanwhile, and pressing again sends nothing. The first Submit is refused: every answer and the question shown stay, and the error is announced. The retry is accepted and the host settles the card."
      >
        <AsyncCard />
      </LabSection>
      <LabSection
        title="Pending again"
        description="The host never answers. Submit, then Withdraw while the answers are still sent, then Reopen: the same card is pending again and sends at once, while the earlier request is ignored."
      >
        <ReopenedCard />
      </LabSection>
      <LabSection
        title="Read-only"
        description="Without onSubmit a pending card is read-only: its options and fields take no changes and there is no Submit, while the tabs and Next step through the questions."
      >
        <ChatQuestion
          id="ask-read-only"
          questions={setupQuestions}
          status="pending"
          data-lab-demo="read-only"
        />
      </LabSection>
    </div>
  );
}
