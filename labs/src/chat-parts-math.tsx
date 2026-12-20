// Math in chat messages (UIC-CHAT-26.6): `$…$` and `$$…$$` typeset by the provider's renderMath,
// beside prices, code and tokens that keep their dollars; a streamed reply and a playground.

import { useEffect, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { type ChatPart, ChatParts } from '../../src/components/chat/index.js';
import { renderKatexMath } from '../../src/components/math-preview/index.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { UiProvider } from '../../src/core/index.js';
import { StateMatrix } from './chrome/index.js';

const reply = [
  String.raw`@Ana, the pool fills in about $\frac{V}{Q} = \frac{48}{6} = 8$ hours. In general the level after $t$ hours is`,
  '',
  String.raw`$$h(t) = h_0 + \frac{Q\,t}{A}$$`,
  '',
  String.raw`A refill costs $5 and a cover $10, so ${'`'}$total${'`'} stays a code name and $\bad{x}$ does not typeset.`,
].join('\n');

const replyParts: ChatPart[] = [
  {
    type: 'text',
    text: reply,
    tokens: [{ start: 0, end: 4, kind: 'mention', id: 'ana', label: '@Ana' }],
  },
];

const options = {
  default: { math: true, renderer: true },
  'math={false}': { math: false, renderer: true },
  'no renderer': { math: true, renderer: false },
} as const;

/** The reply with math read and typeset, with math off, and with no renderer (source shown). */
export function ChatMathCases() {
  return (
    <StateMatrix
      axes={{ option: ['default', 'math={false}', 'no renderer'] }}
      render={({ option }) => {
        const { math, renderer } = options[option];
        return (
          <div style={{ width: 300 }}>
            <UiProvider renderMath={renderer ? renderKatexMath : undefined}>
              <ChatParts parts={replyParts} math={math} />
            </UiProvider>
          </div>
        );
      }}
    />
  );
}

const streamWords = reply.split(' ');
const tick = 120;

/** The reply streamed a word at a time: math typesets once its closing dollar arrives. */
export function ChatMathStream() {
  const [count, setCount] = useState(streamWords.length);
  const isStreaming = count < streamWords.length;
  useEffect(() => {
    if (!isStreaming) return undefined;
    const timer = setTimeout(() => setCount((value) => value + 1), tick);
    return () => clearTimeout(timer);
  }, [count, isStreaming]);
  const parts: ChatPart[] = [
    {
      type: 'text',
      text: streamWords.slice(0, count).join(' '),
      status: isStreaming ? 'streaming' : 'complete',
    },
  ];
  return (
    <div data-lab-demo="chat-math-stream" style={{ display: 'grid', gap: '0.75rem', width: 360 }}>
      <Button onPress={() => setCount(0)} isDisabled={isStreaming}>
        Stream again
      </Button>
      <UiProvider renderMath={renderKatexMath}>
        <ChatParts parts={parts} isStreaming={isStreaming} />
      </UiProvider>
    </div>
  );
}

const playground =
  String.raw`Euler: $e^{i\pi} + 1 = 0$, and the Gaussian integral` +
  '\n\n' +
  String.raw`$$\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}$$`;

/** Type a message and see it read with math on, beside how it reads with math={false}. */
export function ChatMathPlayground() {
  const [text, setText] = useState(playground);
  const parts: ChatPart[] = [{ type: 'text', text }];
  return (
    <div data-lab-demo="chat-math" style={{ display: 'grid', gap: '0.75rem', maxWidth: 520 }}>
      <TextField label="Message text" multiline minRows={4} value={text} onChange={setText} />
      <UiProvider renderMath={renderKatexMath}>
        <dl style={{ display: 'grid', gap: '0.5rem', margin: 0 }}>
          <dt>math on (default)</dt>
          <dd style={{ margin: 0 }}>
            <ChatParts parts={parts} />
          </dd>
          <dt>{'math={false}'}</dt>
          <dd style={{ margin: 0 }}>
            <ChatParts parts={parts} math={false} />
          </dd>
        </dl>
      </UiProvider>
    </div>
  );
}
