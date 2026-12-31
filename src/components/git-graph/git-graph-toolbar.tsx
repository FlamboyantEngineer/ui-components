'use client';

import { RefreshGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { gitGraphStrings } from '../../core/strings/index.js';
import { GitBranchGlyph } from '../../core/view-glyphs.js';
import { Button } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import type { MenuEntry } from '../menu/menu.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import { gitGraphHooks as hooks } from './git-graph-hooks.js';
import type { GitGraphBranch } from './git-log.js';

/** A repository the graph can show. */
export interface GitGraphRepository {
  key: Key;
  /** Its name in the repository menu. */
  label: string;
}

interface GitGraphToolbarProps {
  repositories: readonly GitGraphRepository[];
  repository: Key | null;
  onRepositoryChange: ((key: Key) => void) | undefined;
  branches: readonly GitGraphBranch[];
  branch: string | null;
  onBranchChange: ((branch: string | null) => void) | undefined;
  onRefresh: (() => void) | undefined;
  isLoading: boolean;
  /** Drawn in a container's header rather than the graph's own body. */
  isInHeader: boolean;
}

/** The menu id of every branch together; a branch's own id is its name with a prefix. */
const ALL_BRANCHES = 'all';
const branchId = (name: string) => `branch:${name}`;

/** The menu items of the branches of one kind. */
function listBranchItems(branches: readonly GitGraphBranch[], kind: GitGraphBranch['kind']) {
  return branches.flatMap((branch): MenuEntry[] =>
    branch.kind === kind ? [{ id: branchId(branch.name), label: branch.name }] : [],
  );
}

function readBranchEntries(
  branches: readonly GitGraphBranch[],
  labels: { all: string; local: string; remote: string },
): MenuEntry[] {
  const local = listBranchItems(branches, 'branch');
  const remote = listBranchItems(branches, 'remote');
  return [
    { id: ALL_BRANCHES, label: labels.all },
    ...(local.length > 0
      ? [{ type: 'section' as const, id: 'local', title: labels.local, items: local }]
      : []),
    ...(remote.length > 0
      ? [{ type: 'section' as const, id: 'remote', title: labels.remote, items: remote }]
      : []),
  ];
}

/**
 * The repository menu (with more than one repository), the branch menu, a spinner while the
 * history loads and the refresh button. Each menu shows its current choice and marks it checked.
 */
export function GitGraphToolbar(props: GitGraphToolbarProps) {
  const { repositories, repository, branches, branch, isLoading } = props;
  const strings = useText(gitGraphStrings);
  const current = repositories.find((entry) => entry.key === repository);
  const onBranchChange = props.onBranchChange;
  return (
    <div {...hooks.slot('toolbar', { placement: props.isInHeader ? 'header' : 'body' })}>
      {repositories.length > 1 && current ? (
        <DropdownMenu
          className={hooks.slotClass('repository')}
          label={current.label}
          triggerLabel={strings.gitGraphRepository}
          aria-label={strings.gitGraphRepository}
          variant="ghost"
          size="sm"
          items={repositories.map((entry) => ({ id: entry.key, label: entry.label }))}
          selectionMode="single"
          selectedKeys={[current.key]}
          onAction={(key) => props.onRepositoryChange?.(key)}
          isDisabled={!props.onRepositoryChange}
        />
      ) : null}
      {onBranchChange ? (
        <DropdownMenu
          className={hooks.slotClass('branch')}
          icon={GitBranchGlyph}
          label={branch ?? strings.gitGraphAllBranches}
          triggerLabel={strings.gitGraphBranch}
          aria-label={strings.gitGraphBranch}
          variant="ghost"
          size="sm"
          items={readBranchEntries(branches, {
            all: strings.gitGraphAllBranches,
            local: strings.gitGraphLocalBranches,
            remote: strings.gitGraphRemoteBranches,
          })}
          isFilterable={branches.length > 10}
          selectionMode="single"
          selectedKeys={[branch === null ? ALL_BRANCHES : branchId(branch)]}
          onAction={(key) => {
            const id = String(key);
            onBranchChange(id === ALL_BRANCHES ? null : id.slice(branchId('').length));
          }}
        />
      ) : null}
      {isLoading ? <Spinner className={hooks.slotClass('spinner')} size="sm" /> : null}
      {props.onRefresh ? (
        <Button
          className={hooks.slotClass('refresh')}
          icon={RefreshGlyph}
          label={strings.gitGraphRefresh}
          variant="ghost"
          size="sm"
          isDisabled={isLoading}
          focusableWhenDisabled
          onPress={props.onRefresh}
        />
      ) : null}
    </div>
  );
}
