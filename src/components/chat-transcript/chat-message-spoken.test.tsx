import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { step } from '../../../test/timers.js';
import {
  installTranscriptLayout,
  uninstallTranscriptLayout,
} from '../../../test/transcript-layout-fixtures.js';
import { ChatMessage, ChatTranscript } from './chat-transcript.js';

interface Line {
  id: string;
  text: string;
  isQuiet?: boolean;
}

function Conversation({ lines }: { lines: Line[] }) {
  return (
    <ChatTranscript>
      {lines.map((line) => (
        <ChatMessage key={line.id} id={line.id} author={{ name: 'Helper' }} isQuiet={line.isQuiet}>
          {line.text}
        </ChatMessage>
      ))}
    </ChatTranscript>
  );
}

const announcer = () => screen.getByRole('status');

describe('ChatMessage spoken', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    installTranscriptLayout();
  });

  afterEach(() => {
    uninstallTranscriptLayout();
  });

  it('UIC-CHAT-TRANSCRIPT-2.16 says Spoken in the footer of a spoken message', () => {
    render(
      <ChatMessage origin="received" author={{ name: 'Helper' }} isSpoken>
        Said aloud
      </ChatMessage>,
    );
    expect(screen.getByText('Spoken')).toHaveClass('ui-chat-message__spoken');
  });

  it('UIC-CHAT-TRANSCRIPT-2.16 announces nothing of a quiet arrival, and others as before', () => {
    const first = { id: 'a', text: 'Hello' };
    const { rerender } = render(<Conversation lines={[first]} />);
    rerender(<Conversation lines={[first, { id: 'b', text: 'Heard already', isQuiet: true }]} />);
    step(1000);
    expect(announcer()).toHaveTextContent(/^$/);
    rerender(
      <Conversation
        lines={[
          first,
          { id: 'b', text: 'Heard already', isQuiet: true },
          { id: 'c', text: 'Typed answer' },
        ]}
      />,
    );
    expect(announcer()).toHaveTextContent(/^New message from Helper: Typed answer$/);
  });
});
