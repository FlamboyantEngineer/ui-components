'use client';

import { useEffect, useState } from 'react';
import type { Key } from '../../core/props.js';
import type { GitGraphProps } from './git-graph.js';
import type { GitGraphCommit } from './git-graph-model.js';
import type { GitGraphRepository } from './git-graph-toolbar.js';
import type { GitGraphBranch, GitGraphSource } from './git-log.js';

export interface GitGraphControllerOptions {
  /** Reads each repository's branches and commits. */
  source: GitGraphSource;
  /** The open repositories, in menu order. */
  repositories: readonly GitGraphRepository[];
  /** The repository that shows first. Defaults to the first one. */
  defaultRepository?: Key | undefined;
  /** The most commits read at a time. Defaults to 200. */
  limit?: number | undefined;
}

/** The props a `GitGraph` takes from its controller. */
export type GitGraphControllerProps = Required<
  Pick<
    GitGraphProps,
    | 'commits'
    | 'repositories'
    | 'repository'
    | 'onRepositoryChange'
    | 'branches'
    | 'branch'
    | 'onBranchChange'
    | 'onRefresh'
    | 'isLoading'
    | 'isFailed'
  >
>;

interface RepositoryView {
  branch: string | null;
  branches: readonly GitGraphBranch[];
  commits: readonly GitGraphCommit[];
  /** The read that filled this view: its branch and refresh count. */
  readFor: string | null;
  isFailed: boolean;
}

const emptyView: RepositoryView = {
  branch: null,
  branches: [],
  commits: [],
  readFor: null,
  isFailed: false,
};

const readKey = (branch: string | null, refreshes: number) => `${branch ?? ''}\u0000${refreshes}`;

/**
 * Reads the shown repository's history through `source` and hands a `GitGraph` what to draw. Each
 * open repository keeps its own branch and its last history, so switching between them shows that
 * history at once while it is read again. A branch or refresh reads again; a read that a later one
 * replaced is dropped.
 */
export function useGitGraphController({
  source,
  repositories,
  defaultRepository,
  limit = 200,
}: GitGraphControllerOptions): GitGraphControllerProps {
  const [chosen, setChosen] = useState<Key | null>(defaultRepository ?? null);
  const [views, setViews] = useState<ReadonlyMap<Key, RepositoryView>>(new Map());
  const [refreshes, setRefreshes] = useState(0);
  const repository =
    repositories.find((entry) => entry.key === chosen)?.key ?? repositories[0]?.key ?? null;
  const view = (repository === null ? undefined : views.get(repository)) ?? emptyView;
  const wanted = readKey(view.branch, refreshes);
  const { branch } = view;

  const update = (key: Key, change: (current: RepositoryView) => RepositoryView) =>
    setViews((current) => new Map(current).set(key, change(current.get(key) ?? emptyView)));

  useEffect(() => {
    if (repository === null) return;
    let isCurrent = true;
    const done = (change: Partial<RepositoryView>) => {
      if (!isCurrent) return;
      setViews((current) => {
        const before = current.get(repository) ?? emptyView;
        return new Map(current).set(repository, { ...before, ...change, readFor: wanted });
      });
    };
    Promise.all([
      source.readBranches(repository),
      source.readCommits(repository, { branch, limit }),
    ])
      .then(([branches, commits]) => done({ branches, commits, isFailed: false }))
      .catch(() => done({ isFailed: true }));
    return () => {
      isCurrent = false;
    };
  }, [source, repository, branch, limit, wanted]);

  return {
    commits: view.commits,
    repositories,
    repository,
    onRepositoryChange: setChosen,
    branches: view.branches,
    branch,
    onBranchChange: (next) => {
      if (repository !== null) update(repository, (current) => ({ ...current, branch: next }));
    },
    onRefresh: () => setRefreshes((count) => count + 1),
    isLoading: repository !== null && view.readFor !== wanted,
    isFailed: view.isFailed && view.readFor === wanted,
  };
}
