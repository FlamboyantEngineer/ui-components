import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { entriesOf } from '../../../test/records.js';
import { SparklesGlyph } from '../../core/glyphs.js';
import { UiProvider } from '../../core/provider.js';
import { ChatParts } from './chat-parts.js';
import { ChatToolCall, type ChatToolCallKind } from './chat-tool-call.js';

afterEach(() => vi.unstubAllGlobals());

const statusGlyph = (container: HTMLElement) =>
  container.querySelector('.ui-chat-tool-call__status-glyph');
const groupGlyph = (container: HTMLElement) => container.querySelector('.ui-chat-steps__spinner');

/** Makes the reader ask for reduced motion. */
function stubReducedMotion() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

/** The animated glyph a running call of each kind shows by default. */
const runningGlyphs: Record<ChatToolCallKind, string> = {
  read: 'file-text',
  edit: 'file-text',
  command: 'terminal',
  search: 'search',
  fetch: 'globe',
  other: 'wrench',
};

describe('ChatToolCall animated glyphs', () => {
  it('UIC-CHAT-39.10 animates the glyph of a running call of every kind, an edit as the document', () => {
    for (const [kind, name] of entriesOf(runningGlyphs)) {
      const { container, unmount } = render(
        <ChatToolCall id="call" name="run_tests" kind={kind} status="running" />,
      );
      const glyph = statusGlyph(container);
      expect(glyph).toHaveClass('ui-glyph');
      expect(glyph).toHaveAttribute('data-glyph', name);
      expect(glyph).toHaveAttribute('data-animated', 'true');
      expect(glyph).toHaveAttribute('aria-hidden', 'true');
      expect(glyph?.querySelector('animate, animateTransform, animateMotion')).not.toBeNull();
      unmount();
    }
  });

  it('UIC-CHAT-39.10 shows the still kind glyph once the call ends', () => {
    const { container } = render(
      <ChatToolCall id="call" name="run_tests" kind="command" status="succeeded" />,
    );
    expect(statusGlyph(container)).toHaveAttribute('data-glyph', 'terminal');
    expect(statusGlyph(container)).not.toHaveAttribute('data-animated');
  });

  it('UIC-CHAT-39.10 keeps the spinner when turned off, with a tool glyph or a replaced kind glyph', () => {
    const { container, rerender } = render(
      <ChatToolCall
        id="call"
        name="run_tests"
        kind="command"
        status="running"
        animatesGlyph={false}
      />,
    );
    expect(statusGlyph(container)).toHaveClass('ui-spinner');
    rerender(
      <ChatToolCall
        id="call"
        name="run_tests"
        kind="command"
        status="running"
        glyph={SparklesGlyph}
      />,
    );
    expect(statusGlyph(container)).toHaveClass('ui-spinner');
    rerender(
      <UiProvider glyphs={{ terminal: SparklesGlyph }}>
        <ChatToolCall id="call" name="run_tests" kind="command" status="running" />
      </UiProvider>,
    );
    expect(statusGlyph(container)).toHaveClass('ui-spinner');
    rerender(
      <UiProvider glyphs={{ edit: SparklesGlyph }}>
        <ChatToolCall id="call" name="edit_file" kind="edit" status="running" />
      </UiProvider>,
    );
    expect(statusGlyph(container)).toHaveClass('ui-spinner');
  });

  it('UIC-CHAT-39.10 keeps the spinner for a reader who asks for reduced motion', () => {
    stubReducedMotion();
    const { container } = render(
      <ChatToolCall id="call" name="web_fetch" kind="fetch" status="running" />,
    );
    expect(statusGlyph(container)).toHaveClass('ui-spinner');
  });

  it('UIC-CHAT-27.5 passes animatedToolGlyphs to every tool call of the parts', () => {
    const parts = [
      { type: 'tool-call', id: 't1', name: 'run_tests', kind: 'command', status: 'running' },
    ] as const;
    const { container, rerender } = render(<ChatParts parts={parts} isStreaming />);
    expect(statusGlyph(container)).toHaveAttribute('data-glyph', 'terminal');
    rerender(<ChatParts parts={parts} isStreaming animatedToolGlyphs={false} />);
    expect(statusGlyph(container)).toHaveClass('ui-spinner');
  });

  it('UIC-CHAT-29.2 shows the running call’s animated glyph on its group of steps', () => {
    const parts = [
      { type: 'tool-call', id: 't1', name: 'read_file', kind: 'read', status: 'succeeded' },
      { type: 'tool-call', id: 't2', name: 'web_search', kind: 'search', status: 'running' },
    ] as const;
    const { container, rerender } = render(<ChatParts parts={parts} isStreaming />);
    expect(groupGlyph(container)).toHaveAttribute('data-glyph', 'search');
    expect(groupGlyph(container)).toHaveAttribute('data-animated', 'true');
    rerender(<ChatParts parts={parts} isStreaming animatedToolGlyphs={false} />);
    expect(groupGlyph(container)).toHaveClass('ui-spinner');
    const thinking = [
      parts[0],
      { type: 'reasoning', id: 'r1', text: 'Weighing it up.', status: 'streaming' },
    ] as const;
    rerender(<ChatParts parts={thinking} isStreaming />);
    expect(groupGlyph(container)).toHaveClass('ui-spinner');
    rerender(<ChatParts parts={[{ ...parts[1], kind: 'edit', name: 'edit_file' }]} isStreaming />);
    expect(groupGlyph(container)).toHaveAttribute('data-glyph', 'file-text');
    expect(groupGlyph(container)).toHaveAttribute('data-animated', 'true');
    rerender(<ChatParts parts={[{ ...parts[1], status: 'succeeded' }]} isStreaming={false} />);
    expect(groupGlyph(container)).toBeNull();
  });
});
