// Fake streaming agents for the controller lab: each is a `send` that streams library events.

import type { ChatSendFunction, ChatStreamEvent } from '../../src/components/chat/index.js';
import { createFailingAgent, findDecidedCall } from './chat-agent.js';
import { sleep } from './chat-agent-stream.js';
import { agUiSend, aiSdkSend } from './chat-controller-adapters.js';
import { nextLabId } from './chat-samples.js';

export const readerId = 'reader';
export const helperId = 'helper';

/** The behaviours the lab's fake agent offers. */
export const scenarios = {
  answer: 'Streamed answer',
  command: 'Long command, to steer',
  'approval-awaited': 'Approval, awaited',
  'approval-turn': 'Approval, next turn',
  question: 'Question, awaited',
  'question-steer': 'Question, answer steers',
  failure: 'Fails once',
  compaction: 'Fills the window, compacts',
  everything: 'Every part',
  'ag-ui': 'AG-UI-style stream',
  'ai-sdk': 'AI SDK-style stream',
  'slow-cleanup': 'Slow, failing cleanup',
  'changed-target': 'Changed approval target',
  'duplicate-request': 'Repeated request ID',
  'early-result': 'Result before approval',
} as const;

export type LabScenario = keyof typeof scenarios;

/** Streams `text` a word at a time. */
async function* streamWords(
  text: string,
  signal: AbortSignal,
  pause = 90,
): AsyncGenerator<ChatStreamEvent> {
  for (const word of text.split(/(?<= )/)) {
    await sleep(pause, signal);
    yield { type: 'text-delta', text: word };
  }
}

const answerText =
  'Soak the black beans overnight, then simmer them with onion, garlic and cumin for about an hour. Add the tomatoes in the last twenty minutes so they keep their shape, and season at the end, once the beans are tender.';

const answer: ChatSendFunction = async function* (_messages, { signal }) {
  yield { type: 'status', text: 'Looking up the recipe…' };
  yield {
    type: 'reasoning-delta',
    id: nextLabId('reasoning'),
    text: 'The reader wants a simple bean dish.',
  };
  await sleep(500, signal);
  yield { type: 'status', text: '' };
  yield* streamWords(answerText, signal);
  yield { type: 'finish' };
};

/**
 * Runs a long command, reporting progress, so the reader can steer while it runs: the command goes
 * on and finishes in the reply that started it.
 */
const command: ChatSendFunction = async function* (_messages, { signal }) {
  const id = nextLabId('call');
  yield* streamWords('Running the recipe checks now. ', signal);
  yield { type: 'tool-call', id, name: 'run_command', kind: 'command', target: 'check-recipes' };
  for (let step = 0; step < 14; step += 1) {
    yield { type: 'status', text: 'Running the recipe checks…' };
    await sleep(300, signal);
  }
  yield { type: 'tool-result', id, result: '12 recipes checked, all passing' };
  yield { type: 'status', text: '' };
  yield* streamWords('All twelve recipes pass their checks.', signal);
  yield { type: 'finish' };
};

/**
 * A conversation that fills the model's window: the service reports the room it takes, condenses
 * the conversation, marked where it happens, and goes on.
 */
const compaction: ChatSendFunction = async function* (_messages, { signal }) {
  const id = nextLabId('compaction');
  yield { type: 'usage', tokens: 182_000, window: 200_000 };
  yield { type: 'compaction', id, status: 'running', tokensBefore: 182_000 };
  await sleep(2500, signal);
  yield { type: 'compaction', id, status: 'complete', tokensAfter: 24_000 };
  yield { type: 'status', text: 'Thinking…' };
  await sleep(800, signal);
  yield { type: 'status', text: '' };
  yield* streamWords('So far: the black beans soak overnight and simmer for an hour.', signal);
  yield { type: 'finish' };
};

const approvalAwaited: ChatSendFunction = async function* (_messages, { signal, waitFor }) {
  const id = nextLabId('call');
  yield { type: 'status', text: 'Looking for old drafts…' };
  await sleep(300, signal);
  yield {
    type: 'tool-call',
    id,
    name: 'delete_draft',
    label: 'Delete the old spring menu',
    args: { draft: 'Spring menu (old)' },
  };
  yield { type: 'approval-request', id, scopeLabel: 'this conversation', await: true };
  yield { type: 'status', text: 'Waiting for your approval…' };
  const response = await waitFor(id);
  yield { type: 'status', text: '' };
  if (response.type === 'approval' && response.decision === 'denied') {
    yield { type: 'tool-result', id, error: 'The reader kept the draft.' };
    yield* streamWords('I kept the old spring menu.', signal);
  } else {
    await sleep(500, signal);
    yield { type: 'tool-result', id, result: { deleted: 'Spring menu (old)' } };
    yield* streamWords('Done: the old spring menu is gone.', signal);
  }
  yield { type: 'finish' };
};

const approvalTurn: ChatSendFunction = async function* (messages, { signal }) {
  const decided = findDecidedCall(messages.at(-1));
  if (!decided) {
    const id = nextLabId('call');
    await sleep(300, signal);
    yield {
      type: 'tool-call',
      id,
      name: 'rename_recipe',
      label: 'Rename the recipe to Weeknight chili',
    };
    yield { type: 'approval-request', id, scopeLabel: 'this conversation' };
    yield { type: 'status', text: 'Finishing the approval request…' };
    await sleep(1000, signal);
    yield { type: 'finish' };
    return;
  }
  if (decided.status === 'denied') {
    yield* streamWords('I left the name as it was.', signal);
  } else {
    await sleep(400, signal);
    yield { type: 'tool-result', id: decided.id, result: { name: 'Weeknight chili' } };
    yield* streamWords('Renamed it to Weeknight chili.', signal);
  }
  yield { type: 'finish' };
};

const beans = [
  {
    id: 'black',
    label: 'Black beans',
    description: 'Earthy, hold their shape',
    isRecommended: true,
  },
  { id: 'kidney', label: 'Kidney beans', description: 'Classic and firm' },
  { id: 'pinto', label: 'Pinto beans', description: 'Creamy once cooked' },
];

const question: ChatSendFunction = async function* (_messages, { signal, waitFor }) {
  const id = nextLabId('question');
  await sleep(300, signal);
  yield {
    type: 'question',
    id,
    await: true,
    questions: [
      {
        id: 'beans',
        question: 'Which beans should the chili use?',
        header: 'Beans',
        selectionMode: 'single',
        options: beans,
        allowsOther: true,
      },
    ],
  };
  const response = await waitFor(id);
  const [first] = response.type === 'question' ? response.answers : [];
  const chosen =
    beans.find((bean) => first?.optionIds.includes(bean.id))?.label ?? first?.otherText;
  yield* streamWords(chosen ? `${chosen} it is.` : 'No problem, I will choose.', signal);
  yield { type: 'finish' };
};

/**
 * Asks without waiting and goes on checking the pantry: with the lab's steer handler, the reader's
 * answer steers the reply while the check runs, and only the answered card shows it.
 */
const questionSteer: ChatSendFunction = async function* (_messages, { signal }) {
  const id = nextLabId('call');
  yield* streamWords('I will check the pantry while you choose. ', signal);
  yield {
    type: 'question',
    id: nextLabId('question'),
    questions: [
      {
        id: 'beans',
        question: 'Which beans should the chili use?',
        header: 'Beans',
        selectionMode: 'single',
        options: beans,
      },
    ],
  };
  yield { type: 'tool-call', id, name: 'check_pantry', kind: 'search', target: 'pantry' };
  for (let step = 0; step < 14; step += 1) {
    yield { type: 'status', text: 'Checking the pantry…' };
    await sleep(300, signal);
  }
  yield { type: 'tool-result', id, result: 'Onions, cumin and tomatoes in stock' };
  yield { type: 'status', text: '' };
  yield* streamWords(
    'You have the onions, cumin and tomatoes; only the beans are left to buy.',
    signal,
  );
  yield { type: 'finish' };
};

const failure = createFailingAgent(
  {
    before: 'Checking the pantry list',
    error: 'The pantry service is busy. Try again.',
    after: ': you have rice, lentils and two onions.',
  },
  { reader: readerId, stream: streamWords },
);

const everything: ChatSendFunction = async function* (_messages, { signal }) {
  const plan = nextLabId('plan');
  const call = nextLabId('call');
  const step = (stepId: string, status: 'in-progress' | 'done') =>
    ({ type: 'plan-step', planId: plan, stepId, status }) as const;
  yield {
    type: 'plan',
    id: plan,
    title: 'Dinner for four',
    steps: [
      { id: 'find', label: 'Find a recipe', status: 'in-progress' },
      { id: 'list', label: 'Write the shopping list', status: 'pending' },
    ],
  };
  yield { type: 'reasoning-delta', id: nextLabId('reasoning'), text: 'Four people, one pot.' };
  await sleep(300, signal);
  yield { type: 'tool-call', id: call, name: 'search_recipes', args: { query: 'one-pot dinner' } };
  await sleep(300, signal);
  yield { type: 'tool-result', id: call, result: ['Black bean chili'] };
  yield step('find', 'done');
  yield step('list', 'in-progress');
  yield {
    type: 'source',
    source: { id: 'guide', title: 'The bean guide', url: 'https://example.com/beans' },
  };
  yield* streamWords('Black bean chili feeds four [1].', signal);
  yield {
    type: 'code',
    code: 'beans: 500 g\nonions: 2\ntomatoes: 800 g',
    title: 'shopping-list.txt',
  };
  yield { type: 'code', code: '$ print shopping-list.txt\nbeans: 500 g', variant: 'terminal' };
  yield { type: 'diff', title: 'menu.md', oldText: 'Monday: soup', newText: 'Monday: chili' };
  yield {
    type: 'file',
    attachment: { id: nextLabId('file'), name: 'chili.pdf', mediaType: 'application/pdf' },
  };
  yield { type: 'custom', name: 'timer', data: { minutes: 60 } };
  yield step('list', 'done');
  yield { type: 'finish' };
};

/**
 * Finishes at once, then spends three seconds closing its connection and fails doing so: the reply
 * is complete at finish, and the failure afterwards changes nothing.
 */
const slowCleanup: ChatSendFunction = async function* (_messages, { signal }) {
  try {
    yield* streamWords('The beans are ready to serve.', signal);
    yield { type: 'finish' };
  } finally {
    await new Promise((resolve) => {
      setTimeout(resolve, 3000);
    });
    // The lab's own transport failing as it closes, after the reply finished.
    // eslint-disable-next-line no-unsafe-finally -- the lab transport fails as it closes, after the reply finished
    throw new Error('The connection closed badly.');
  }
};

function invalidApproval(problem: 'target' | 'repeat' | 'result'): ChatSendFunction {
  return async function* (_messages, { signal }) {
    const id = nextLabId('call');
    const call = { type: 'tool-call', id, name: 'read_recipe', target: 'Soup' } as const;
    const request = { type: 'approval-request', id, await: true } as const;
    try {
      yield call;
      yield request;
      if (problem === 'target') yield { ...call, target: 'Chili' };
      else if (problem === 'repeat') yield request;
      else yield { type: 'tool-result', id, result: 'Done' };
    } finally {
      // Like a transport that cannot close its stream until the controller aborts the request.
      if (!signal.aborted)
        await new Promise((resolve) => {
          signal.addEventListener('abort', resolve);
        });
    }
  };
}

export const agents: Record<LabScenario, ChatSendFunction> = {
  answer,
  command,
  'approval-awaited': approvalAwaited,
  'approval-turn': approvalTurn,
  question,
  'question-steer': questionSteer,
  failure,
  compaction,
  everything,
  'ag-ui': agUiSend,
  'ai-sdk': aiSdkSend,
  'slow-cleanup': slowCleanup,
  'changed-target': invalidApproval('target'),
  'duplicate-request': invalidApproval('repeat'),
  'early-result': invalidApproval('result'),
};
