'use client';

import { type KeyboardEvent, useContext, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { gitGraphStrings } from '../../core/strings/index.js';
import { HeaderSlotContext } from '../../utils/header-slot.js';
import { isElement } from '../../utils/is-element.js';
import { hasCommandModifier } from '../../utils/is-free-edit-key.js';
import { Button } from '../button/button.js';
import { PreviewTrigger } from '../hover-card/hover-card.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { GitGraphCard } from './git-graph-card.js';
import { GitGraphCell } from './git-graph-cell.js';
import { gitGraphHooks as hooks } from './git-graph-hooks.js';
import {
  type GitGraphCommit,
  type GitGraphCommitLink,
  type GitGraphRowLayout,
  layoutGitGraph,
  orderGitCommits,
} from './git-graph-model.js';
import { GitGraphRefs, orderGitRefs } from './git-graph-refs.js';
import { type GitGraphRepository, GitGraphToolbar } from './git-graph-toolbar.js';
import type { GitGraphBranch } from './git-log.js';

export interface GitGraphProps extends BaseProps, RefProps<HTMLDivElement> {
  /** Names the graph's list of commits. */
  label: string;
  /** The commits to draw, in any order: the graph lists each before its parents, newest first. */
  commits: readonly GitGraphCommit[];
  /** The open repositories; with more than one, a menu picks which one shows. */
  repositories?: readonly GitGraphRepository[] | undefined;
  /** The key of the repository that shows. */
  repository?: Key | null | undefined;
  /** Receives the key of the repository the reader picks. */
  onRepositoryChange?: ((key: Key) => void) | undefined;
  /** The branches the branch menu offers. */
  branches?: readonly GitGraphBranch[] | undefined;
  /** The branch whose history shows, or `null` for every branch. Defaults to `null`. */
  branch?: string | null | undefined;
  /** Receives the branch the reader picks, or `null` for every branch. Without it there is no menu. */
  onBranchChange?: ((branch: string | null) => void) | undefined;
  /** Reads the history again: shows a refresh button, and a retry after a failure. */
  onRefresh?: (() => void) | undefined;
  /** The history is being read: shows a spinner and marks the list busy. */
  isLoading?: boolean | undefined;
  /** The history could not be read: shows the provider's `gitGraphLoadFailed` text. */
  isFailed?: boolean | undefined;
  /** Receives the commit a row's press, Enter or Space activates. */
  onCommitAction?: ((commit: GitGraphCommit) => void) | undefined;
  /** The page a commit's card links to, such as the commit on the remote's site. */
  getCommitLink?: ((commit: GitGraphCommit) => GitGraphCommitLink | undefined) | undefined;
  /** How many lane colors the sheet defines; lanes take them in turn. Defaults to 10. */
  colorCount?: number | undefined;
}

interface GitGraphRowProps {
  commit: GitGraphCommit;
  layout: GitGraphRowLayout;
  colorCount: number;
  onCommitAction: ((commit: GitGraphCommit) => void) | undefined;
  getCommitLink: ((commit: GitGraphCommit) => GitGraphCommitLink | undefined) | undefined;
}

/** The row a key moves focus to from `index` of `count`, or null for another key. */
function findRowTarget(key: string, index: number, count: number): number | null {
  switch (key) {
    case 'ArrowUp':
      return index - 1;
    case 'ArrowDown':
      return index + 1;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/**
 * Up and Down step between the rows' commit buttons, Home and End reach the ends. A chord with a
 * modifier, and a key already handled, stay with the browser and the host.
 */
function moveRowFocus(event: KeyboardEvent<HTMLUListElement>) {
  if (hasCommandModifier(event) || event.shiftKey || event.defaultPrevented) return;
  const { target } = event;
  const buttons = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(`.${hooks.slotClass('commit')}`),
  );
  const index = buttons.findIndex((button) => isElement(target) && button.contains(target));
  if (index < 0) return;
  const next = findRowTarget(event.key, index, buttons.length);
  const button = next === null ? undefined : buttons[next];
  if (!button) return;
  event.preventDefault();
  button.focus();
}

function GitGraphRow({
  commit,
  layout,
  colorCount,
  onCommitAction,
  getCommitLink,
}: GitGraphRowProps) {
  const strings = useText(gitGraphStrings);
  const refs = commit.refs ?? [];
  const colorSlot = layout.color % colorCount;
  const isMerge = new Set(commit.parents).size > 1;
  const isHead = refs.some((ref) => ref.kind === 'head');
  // The name joins the subject with the merge and the refs in words.
  const name = [
    commit.subject,
    ...(isMerge ? [strings.gitGraphMerge] : []),
    ...orderGitRefs(refs).map((ref) => strings.gitGraphRef(ref.kind, ref.name)),
  ].join(', ');
  return (
    <li {...hooks.slot('row', { color: colorSlot, merge: isMerge, head: isHead })}>
      <PreviewTrigger
        className={hooks.slotClass('commit')}
        trigger="hover"
        preview={
          <GitGraphCard commit={commit} colorSlot={colorSlot} link={getCommitLink?.(commit)} />
        }
        previewLabel={commit.subject}
        onPress={onCommitAction ? () => onCommitAction(commit) : undefined}
      >
        <VisuallyHidden as="span">{name}</VisuallyHidden>
        <GitGraphCell layout={layout} colorCount={colorCount} isMerge={isMerge} isHead={isHead} />
        <span {...hooks.slot('message')} aria-hidden="true">
          {commit.subject}
        </span>
        {refs.length > 0 ? <GitGraphRefs refs={refs} colorSlot={colorSlot} isDecorative /> : null}
      </PreviewTrigger>
    </li>
  );
}

/** The failure, with a retry, or the empty history; nothing otherwise. */
function GitGraphStatus({
  isFailed,
  isEmpty,
  onRefresh,
}: {
  isFailed: boolean;
  isEmpty: boolean;
  onRefresh: (() => void) | undefined;
}) {
  const strings = useText(gitGraphStrings);
  if (!isFailed && !isEmpty) return null;
  return (
    <div {...hooks.slot('status', { failed: isFailed })} role={isFailed ? 'alert' : undefined}>
      {isFailed ? strings.gitGraphLoadFailed : strings.gitGraphEmpty}
      {isFailed && onRefresh ? (
        <Button className={hooks.slotClass('retry')} size="sm" onPress={onRefresh}>
          {strings.gitGraphRefresh}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * A commit history drawn as a graph after VS Code's, one row per commit: colored lanes with a node
 * per commit, its subject and badges for the refs at it. Hovering or focusing a row opens a card
 * with the contributors, the date, the whole message, the change counts and the hash with a copy
 * button. A toolbar picks the
 * repository and the branch, and refreshes. It fills any container: a page, a pane or a
 * `DockPanelSegment`.
 */
export function GitGraph({
  label,
  commits,
  repositories = [],
  repository = null,
  onRepositoryChange,
  branches = [],
  branch = null,
  onBranchChange,
  onRefresh,
  isLoading = false,
  isFailed = false,
  onCommitAction,
  getCommitLink,
  colorCount = 10,
  className,
  id,
  ref,
  ...rest
}: GitGraphProps) {
  const ordered = useMemo(() => orderGitCommits(commits), [commits]);
  const layouts = useMemo(() => layoutGitGraph(ordered), [ordered]);
  const slots = Math.max(1, Math.floor(colorCount));
  const isEmpty = !isLoading && !isFailed && ordered.length === 0;
  // In a titled container's header, such as a dock panel segment's, the toolbar sits by the title.
  const headerSlot = useContext(HeaderSlotContext);
  const toolbar = (
    <GitGraphToolbar
      {...{ repositories, repository, onRepositoryChange, branches, branch, onBranchChange }}
      {...{ onRefresh, isLoading }}
      isInHeader={headerSlot !== null}
    />
  );
  return (
    <div
      {...hooks.root({ className, props: rest, data: { loading: isLoading, failed: isFailed } })}
      id={id}
      ref={ref}
    >
      {headerSlot ? createPortal(toolbar, headerSlot) : toolbar}
      <GitGraphStatus {...{ isFailed, onRefresh }} isEmpty={isEmpty} />
      <ul
        {...hooks.slot('list')}
        aria-label={label}
        aria-busy={isLoading || undefined}
        // React Aria's buttons keep their key events to themselves; the list reads them first.
        onKeyDownCapture={moveRowFocus}
      >
        {ordered.map((commit, index) => {
          const layout = layouts[index];
          return layout ? (
            <GitGraphRow
              key={commit.hash}
              {...{ commit, layout, onCommitAction, getCommitLink }}
              colorCount={slots}
            />
          ) : null;
        })}
      </ul>
    </div>
  );
}

export type { GitGraphRepository } from './git-graph-toolbar.js';
