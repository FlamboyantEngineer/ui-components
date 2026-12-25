// A page whose content is hidden for a moment by a Suspense fallback, as when a part of it fetches anew.
import { act, render, screen } from '@testing-library/react';
import { type ReactNode, Suspense, use } from 'react';
import { expect } from 'vitest';
import { useStoreValue } from '../src/utils/use-store-value.js';
import { createValueStore, type ValueStore } from '../src/utils/value-store.js';
import { deferred } from './deferred.js';

function Neighbour({ wait }: { wait: ValueStore<Promise<void> | null> }) {
  const pending = useStoreValue(wait);
  if (pending) use(pending);
  return null;
}

/** Renders `content` beside a neighbour. `suspend` puts the fallback in its place, `resume` ends it. */
export function renderBesideSuspending(content: ReactNode) {
  const wait = createValueStore<Promise<void> | null>(null);
  const view = render(
    <Suspense fallback={<p>Fetching</p>}>
      <Neighbour wait={wait} />
      {content}
    </Suspense>,
  );
  const fetching = deferred();
  return {
    ...view,
    suspend: async () => {
      await act(async () => wait.set(fetching.promise));
      expect(screen.getByText('Fetching')).toBeVisible();
    },
    resume: async () => {
      await act(async () => fetching.resolve());
      expect(screen.queryByText('Fetching')).not.toBeInTheDocument();
    },
  };
}
