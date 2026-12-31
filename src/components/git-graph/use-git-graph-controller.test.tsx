import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { commitOf, forkAndMerge } from '../../../test/git-graph-fixtures.js';
import type { Key } from '../../core/props.js';
import { GitGraph } from './git-graph.js';
import type { GitGraphCommit } from './git-graph-model.js';
import type { GitGraphReadOptions, GitGraphSource } from './git-log.js';
import { useGitGraphController } from './use-git-graph-controller.js';

interface PendingRead {
  repository: Key;
  options: GitGraphReadOptions;
  resolve: (commits: GitGraphCommit[]) => void;
  reject: (error: Error) => void;
}

/** A source whose commit reads the test settles one by one. */
function createManualSource() {
  const reads: PendingRead[] = [];
  const source: GitGraphSource = {
    readBranches: async () => [
      { name: 'main', kind: 'branch', isCurrent: true },
      { name: 'feature', kind: 'branch' },
    ],
    readCommits: (repository, options) =>
      new Promise((resolve, reject) => {
        reads.push({ repository, options, resolve, reject });
      }),
  };
  return { source, reads };
}

const repositories = [
  { key: 'app', label: 'app' },
  { key: 'handbook', label: 'handbook' },
];

function Harness({ source }: { source: GitGraphSource }) {
  const graph = useGitGraphController({ source, repositories, limit: 30 });
  return <GitGraph label="History" {...graph} />;
}

const rowCount = () => document.querySelectorAll('.ui-git-graph__row').length;

describe('useGitGraphController', () => {
  it('UIC-GIT-GRAPH-2.3 reads the shown repository, keeps each one, and drops replaced reads', async () => {
    const user = userEvent.setup();
    const { source, reads } = createManualSource();
    const { container } = render(<Harness source={source} />);
    const root = container.firstElementChild;
    expect(root).toHaveAttribute('data-loading', 'true');
    await waitFor(() => expect(reads).toHaveLength(1));
    expect(reads[0]).toMatchObject({ repository: 'app', options: { branch: null, limit: 30 } });
    await act(async () => reads[0]?.resolve(forkAndMerge));
    expect(root).not.toHaveAttribute('data-loading');
    expect(rowCount()).toBe(4);

    // A branch read that a later one replaces is dropped.
    await user.click(screen.getByRole('button', { name: 'Branch All branches' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'feature' }));
    await waitFor(() => expect(reads).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: 'Branch feature' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'main' }));
    await waitFor(() => expect(reads).toHaveLength(3));
    await act(async () => reads[1]?.resolve([commitOf('x', [], '2026-12-01T00:00:00Z')]));
    expect(rowCount()).toBe(4);
    await act(async () => reads[2]?.resolve(forkAndMerge.slice(0, 2)));
    expect(rowCount()).toBe(2);
    expect(reads[2]?.options.branch).toBe('main');

    // Another repository reads on its own; going back shows the kept history at once.
    await user.click(screen.getByRole('button', { name: 'Repository app' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'handbook' }));
    await waitFor(() => expect(reads).toHaveLength(4));
    expect(reads[3]).toMatchObject({ repository: 'handbook', options: { branch: null } });
    await act(async () => reads[3]?.reject(new Error('fatal')));
    expect(screen.getByRole('alert')).toHaveTextContent('The history could not be read.');
    await user.click(screen.getByRole('button', { name: 'Repository handbook' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'app' }));
    expect(rowCount()).toBe(2);
    expect(screen.getByRole('button', { name: 'Branch main' })).toBeInTheDocument();
  });

  it('UIC-GIT-GRAPH-2.3 reads again on refresh', async () => {
    const user = userEvent.setup();
    const { source, reads } = createManualSource();
    render(<Harness source={source} />);
    await waitFor(() => expect(reads).toHaveLength(1));
    await act(async () => reads[0]?.resolve(forkAndMerge));
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(reads).toHaveLength(2));
    await act(async () => reads[1]?.resolve(forkAndMerge.slice(1)));
    expect(rowCount()).toBe(3);
  });
});
