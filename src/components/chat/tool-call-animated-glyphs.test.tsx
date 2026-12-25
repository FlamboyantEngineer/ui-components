import { render } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { recordIntersections } from '../../../test/observers.js';
import { entriesOf } from '../../../test/records.js';
import { SparklesGlyph, sparklesPath } from '../../core/glyphs.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { ChatParts } from './chat-parts.js';
import { ChatToolCall, type ChatToolCallKind } from './chat-tool-call.js';

const statusGlyph = (container: HTMLElement) =>
  container.querySelector('.ui-chat-tool-call__status-glyph');
const groupGlyph = (container: HTMLElement) => container.querySelector('.ui-chat-steps__spinner');

/** The markup with its instance ids (`useId`) blanked, so two renders compare by shape. */
function withoutIds(markup: string | undefined): string | undefined {
  return markup?.replaceAll(/ui-glyph[\w-]*/g, 'id');
}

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
  read: 'book-open',
  edit: 'file-document',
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

  it('UIC-CHAT-39.10 UIC-CHAT-39.9 shows the first frame of the animated glyph once a call succeeded', () => {
    for (const kind of ['read', 'edit', 'command', 'search', 'fetch', 'other'] as const) {
      const { container: runningContainer, unmount: unmountRunning } = render(
        <ChatToolCall id="call" name="--" kind={kind} status="running" />,
      );
      const moving = statusGlyph(runningContainer)?.cloneNode(true);
      unmountRunning();
      const { container: doneContainer, unmount: unmountDone } = render(
        <ChatToolCall id="call" name="--" kind={kind} status="succeeded" />,
      );
      const still = statusGlyph(doneContainer);
      expect(still).not.toHaveAttribute('data-animated');
      expect(still?.querySelector('animate, animateTransform')).toBeNull();
      expect(moving).toBeInstanceOf(Element);
      if (moving instanceof Element) {
        for (const motion of moving.querySelectorAll('animate, animateTransform')) motion.remove();
        moving.removeAttribute('data-animated');
        expect(withoutIds(still?.outerHTML)).toBe(withoutIds(moving.outerHTML));
      }
      unmountDone();
    }
  });

  it('UIC-CHAT-39.10 turns the pages of the open book while a read runs', () => {
    const { container } = render(
      <ChatToolCall id="call" name="read_file" kind="read" status="running" />,
    );
    const book = statusGlyph(container);
    expect(book).toHaveAttribute('data-glyph', 'book-open');
    const turns = book?.querySelectorAll('animate[attributeName="d"]');
    expect(turns).toHaveLength(2);
    for (const turn of turns ?? []) expect(turn).toHaveAttribute('dur', '3.54s');
    const maskId = book?.querySelector('mask')?.id;
    expect(maskId).toMatch(/^ui-glyph/);
    expect(book?.querySelector(`path[mask="url(#${maskId})"]`)).not.toBeNull();
  });

  it('UIC-CHAT-39.10 keeps a provider book once a read succeeded', () => {
    const { container } = render(
      <UiProvider glyphs={{ 'book-open': SparklesGlyph }}>
        <ChatToolCall id="call" name="read_file" kind="read" status="succeeded" />
      </UiProvider>,
    );
    expect(statusGlyph(container)?.querySelector('path')).toHaveAttribute('d', sparklesPath);
  });

  it('UIC-CHAT-39.10 keeps a provider glyph once a call succeeded', () => {
    const { container, rerender } = render(
      <UiProvider glyphs={{ edit: SparklesGlyph }}>
        <ChatToolCall id="call" name="edit_file" kind="edit" status="succeeded" />
      </UiProvider>,
    );
    expect(statusGlyph(container)?.querySelector('path')).toHaveAttribute('d', sparklesPath);
    rerender(
      <UiProvider glyphs={{ terminal: SparklesGlyph }}>
        <ChatToolCall id="call" name="run_tests" kind="command" status="succeeded" />
      </UiProvider>,
    );
    expect(statusGlyph(container)?.querySelector('clipPath')).toBeNull();
    expect(statusGlyph(container)?.querySelector('path')).toHaveAttribute('d', sparklesPath);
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
    expect(groupGlyph(container)).toHaveAttribute('data-glyph', 'file-document');
    expect(groupGlyph(container)).toHaveAttribute('data-animated', 'true');
    rerender(<ChatParts parts={[{ ...parts[1], status: 'succeeded' }]} isStreaming={false} />);
    expect(groupGlyph(container)).toBeNull();
  });

  it('UIC-CHAT-39.10 rests the animated glyph while it is out of view', () => {
    const { observers, latest } = recordIntersections();
    const paused = new Set<SVGSVGElement>();
    // jsdom has no SVG animations.
    Object.assign(SVGSVGElement.prototype, {
      pauseAnimations(this: SVGSVGElement) {
        paused.add(this);
      },
      unpauseAnimations(this: SVGSVGElement) {
        paused.delete(this);
      },
    });
    onTestFinished(() => {
      for (const name of ['pauseAnimations', 'unpauseAnimations']) {
        Reflect.deleteProperty(SVGSVGElement.prototype, name);
      }
    });
    const call = { id: 'call', name: 'read_file', kind: 'read' } as const;
    const { container, rerender } = render(<ChatToolCall {...call} status="running" />);
    const glyph = requireDefined(statusGlyph(container) ?? undefined);
    latest().report(glyph, false);
    expect([...paused]).toEqual([glyph]);
    latest().report(glyph, true);
    expect(paused.size).toBe(0);
    // A still glyph has nothing to rest.
    rerender(<ChatToolCall {...call} status="succeeded" />);
    expect(observers).toHaveLength(1);
    expect(latest().targets.size).toBe(0);
  });
});
