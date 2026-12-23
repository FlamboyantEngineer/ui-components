import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ChatPart } from './chat-part.js';
import { ChatParts } from './chat-parts.js';
import { type ChatStreamEvent, reduceChatStream } from './chat-stream.js';

/** Parts as a server's JSON brings them, which nothing checked. */
const readParts = (json: string): ChatPart[] => {
  const parts: ChatPart[] = JSON.parse(json);
  return parts;
};
const readEvent = (json: string): ChatStreamEvent => {
  const event: ChatStreamEvent = JSON.parse(json);
  return event;
};

const text = '{"type":"text","text":"Still here"}';

describe('Chat values the library does not know', () => {
  it.each([
    '{"type":"tool-call","id":"c","name":"look_up","kind":"fly","status":"succeeded"}',
    '{"type":"tool-call","id":"c","name":"look_up","kind":"fly","status":"running"}',
    '{"type":"tool-call","id":"c","name":"look_up","kind":"constructor","status":"running"}',
    '{"type":"tool-call","id":"c","name":"look_up","kind":"search","status":"queued"}',
    '{"type":"tool-call","id":"c","name":"look_up","kind":"toString","status":"valueOf"}',
  ])('UIC-CHAT-39.3 UIC-CHAT-39.7 draws a tool call with an unknown kind or status: %s', (part) => {
    const { container } = render(<ChatParts parts={readParts(`[${text},${part}]`)} />);
    expect(screen.getByText('Still here')).toBeInTheDocument();
    expect(container.querySelector('.ui-chat-tool-call')).toBeInTheDocument();
  });

  it('UIC-CHAT-9.2 draws a plan step with an unknown status as pending', () => {
    const plan =
      '{"type":"plan","id":"p","steps":[{"id":"a","label":"Pack","status":"nope"},{"id":"b","label":"Go","status":"done"}]}';
    render(<ChatParts parts={readParts(`[${text},${plan}]`)} />);
    const [pack, go] = screen.getAllByRole('listitem');
    expect(pack).toHaveAttribute('data-status', 'pending');
    expect(go).toHaveAttribute('data-status', 'done');
  });

  it('UIC-CHAT-11.8 leaves the reply as it is for an unknown stream event', () => {
    const reply = { id: 'r', createdAt: '2026-04-20T10:00:00Z', parts: readParts(`[${text}]`) };
    expect(reduceChatStream(reply, readEvent('{"type":"heartbeat"}'))).toBe(reply);
    expect(reduceChatStream(reply, readEvent('{"type":"constructor"}'))).toBe(reply);
  });
});
