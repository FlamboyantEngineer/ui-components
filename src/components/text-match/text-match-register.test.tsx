import { act, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { TextMatch, TextMatchProvider } from './text-match.js';

describe('TextMatchProvider registration', () => {
  it('UIC-TEXT-MATCH-2.3 registers once with an inline registerText that updates state above the provider', async () => {
    let calls = 0;
    function Host() {
      const [shown, setShown] = useState<readonly string[]>([]);
      return (
        <>
          <TextMatchProvider
            query="fox"
            registerText={(text) => {
              calls += 1;
              setShown((current) => [...current, text]);
              return () => setShown((current) => current.filter((entry) => entry !== text));
            }}
          >
            <p>
              <TextMatch>The quick brown fox</TextMatch>
            </p>
          </TextMatchProvider>
          <p>Shown: {shown.join(', ')}</p>
        </>
      );
    }
    render(<Host />);
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
    });
    expect(calls).toBe(1);
    expect(screen.getByText('Shown: The quick brown fox')).toBeInTheDocument();
  });

  it('UIC-TEXT-MATCH-2.3 registers with the latest registerText and unregisters with the function it returned', () => {
    const log: string[] = [];
    const register = (name: string) => (text: string) => {
      log.push(`${name} +${text}`);
      return () => log.push(`${name} -${text}`);
    };
    const view = (name: string, text: string) => (
      <TextMatchProvider query="a" registerText={register(name)}>
        <TextMatch>{text}</TextMatch>
      </TextMatchProvider>
    );
    const { rerender, unmount } = render(view('first', 'alpha'));
    rerender(view('second', 'alpha'));
    rerender(view('third', 'beta'));
    unmount();
    expect(log).toEqual(['first +alpha', 'first -alpha', 'third +beta', 'third -beta']);
  });
});
