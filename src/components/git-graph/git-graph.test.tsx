import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { forkAndMerge } from '../../../test/git-graph-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { advance, useFakeClock } from '../../../test/timers.js';
import { DockPanelSegment } from '../dock-panel/dock-panel.js';
import { GitGraph } from './git-graph.js';

const repositories = [
  { key: 'app', label: 'app' },
  { key: 'handbook', label: 'handbook' },
];

function rowOf(subject: string) {
  const row = screen
    .getByText(subject, { selector: '.ui-git-graph__message' })
    .closest('.ui-git-graph__row');
  if (!(row instanceof HTMLElement)) throw new Error(`No row for ${subject}`);
  return row;
}

describe('GitGraph', () => {
  it('UIC-GIT-GRAPH-1.2 UIC-GIT-GRAPH-1.6 draws one row per commit with lanes, nodes and refs', () => {
    const { container } = render(
      <GitGraph
        label="History"
        commits={forkAndMerge}
        className="extra"
        data-testid="graph"
        id="g"
      />,
    );
    const root = container.firstElementChild;
    expect(root).toHaveClass('ui-git-graph', 'extra');
    expect(root).toHaveAttribute('data-testid', 'graph');
    expect(root).toHaveAttribute('id', 'g');
    const list = screen.getByRole('list', { name: 'History' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('.ui-git-graph__message')?.textContent)).toEqual([
      'Merge branch feature',
      'Commit c',
      'Commit b',
      'Commit a',
    ]);
    const merge = rowOf('Merge branch feature');
    expect(merge).toHaveAttribute('data-merge', 'true');
    expect(merge).toHaveAttribute('data-head', 'true');
    expect(merge.querySelector('.ui-git-graph__graph')).toHaveAttribute('data-width', '2');
    expect(merge.querySelector('.ui-git-graph__node')).toHaveAttribute('data-merge', 'true');
    expect(
      [...merge.querySelectorAll('.ui-git-graph__line')].map((line) =>
        line.getAttribute('data-color'),
      ),
    ).toEqual(['0', '1']);
    const chips = [...merge.querySelectorAll('.ui-git-graph__ref')];
    expect(chips.map((chip) => chip.getAttribute('data-kind'))).toEqual(['head', 'remote']);
    // origin/main repeats main at the commit: its badge is the remote's glyph alone.
    expect(chips[1]).toHaveAttribute('data-compact', 'true');
    expect(chips[1]).toHaveAttribute('title', 'origin/main');
    expect(chips[1]?.querySelector('.ui-git-graph__ref-name')).toBeNull();
    expect(chips[0]?.querySelector('.ui-git-graph__ref-name')).toHaveTextContent('main');
    expect(merge.querySelector('.ui-git-graph__node')).toHaveAttribute('r', '6.5');
    expect(rowOf('Commit b').querySelector('.ui-git-graph__node')).toHaveAttribute('r', '4');
    expect(
      screen.getByRole('button', {
        name: 'Merge branch feature, Merge, Current branch main, Remote branch origin/main',
      }),
    ).toBeInTheDocument();
    expect(rowOf('Commit c')).toHaveAttribute('data-color', '1');
    expectHooksMatchSpec(container, 'GIT-GRAPH', {
      callerAttributes: ['data-testid'],
      slots: [
        'ui-git-graph__toolbar',
        'ui-git-graph__list',
        'ui-git-graph__row',
        'ui-git-graph__commit',
        'ui-git-graph__graph',
        'ui-git-graph__line',
        'ui-git-graph__node',
        'ui-git-graph__message',
        'ui-git-graph__refs',
        'ui-git-graph__ref',
        'ui-git-graph__ref-icon',
        'ui-git-graph__ref-name',
      ],
    });
  });

  it('UIC-GIT-GRAPH-1.1 UIC-GIT-GRAPH-1.2 wraps lane colors at colorCount and reports pressed commits', async () => {
    const user = userEvent.setup();
    const onCommitAction = vi.fn();
    render(
      <GitGraph
        label="History"
        commits={forkAndMerge}
        colorCount={1}
        onCommitAction={onCommitAction}
      />,
    );
    expect(rowOf('Commit c')).toHaveAttribute('data-color', '0');
    await user.click(screen.getByRole('button', { name: 'Commit b' }));
    expect(onCommitAction).toHaveBeenCalledWith(expect.objectContaining({ subject: 'Commit b' }));
  });

  it('UIC-GIT-GRAPH-1.2 moves focus between rows with the arrow keys, Home and End', async () => {
    const user = userEvent.setup();
    render(<GitGraph label="History" commits={forkAndMerge} />);
    const buttons = screen.getAllByRole('button');
    buttons[0]?.focus();
    await user.keyboard('{ArrowDown}');
    expect(buttons[1]).toHaveFocus();
    await user.keyboard('{End}');
    expect(buttons[3]).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(buttons[2]).toHaveFocus();
    await user.keyboard('{Home}');
    expect(buttons[0]).toHaveFocus();
  });

  it('UIC-GIT-GRAPH-1.2 leaves the row keys with a modifier to the browser', async () => {
    const user = userEvent.setup();
    render(<GitGraph label="History" commits={forkAndMerge} />);
    const buttons = screen.getAllByRole('button');
    buttons[1]?.focus();
    for (const chord of [
      '{Alt>}{ArrowUp}{/Alt}',
      '{Control>}{Home}{/Control}',
      '{Shift>}{End}{/Shift}',
      '{Meta>}{ArrowDown}{/Meta}',
    ]) {
      await user.keyboard(chord);
      expect(buttons[1]).toHaveFocus();
    }
  });

  it('UIC-GIT-GRAPH-1.3 opens a card with contributors, the message and a hash to copy', async () => {
    useFakeClock();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <GitGraph
        label="History"
        commits={forkAndMerge}
        getCommitLink={({ hash }) => ({
          href: `https://example.com/commit/${hash}`,
          label: 'Open on example.com',
        })}
      />,
    );
    await user.hover(screen.getByRole('button', { name: /^Merge branch feature,/ }));
    await advance(600);
    const card = screen.getByRole('dialog', { name: 'Merge branch feature' });
    expect(within(card).getByText(/Brings the feature in/)).toBeInTheDocument();
    const people = within(card).getByRole('list', { name: 'Contributors' });
    const rows = within(people).getAllByRole('listitem', { name: '' });
    expect(rows.map((row) => row.getAttribute('data-role'))).toEqual(['author', 'co-author']);
    const author = htmlElement(rows[0]);
    expect(within(author).getByRole('link', { name: 'Maria Santos' })).toHaveAttribute(
      'href',
      'mailto:maria@example.com',
    );
    expect(author.querySelector('.ui-git-graph-card__absolute-date')).toHaveTextContent(
      /^\(December 1, 2026 at \d{1,2}:00\s?[AP]M\)$/,
    );
    expect(within(htmlElement(rows[1])).getByText('(Co-author)')).toBeInTheDocument();
    expect(card.querySelector('.ui-git-graph-card__stats')).toHaveTextContent(
      '1 file changed, 2 insertions(+), 1 deletion(-)',
    );
    expect(within(card).getByText('d'.repeat(7))).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /Open on example.com/ })).toHaveAttribute(
      'href',
      `https://example.com/commit/${'d'.repeat(40)}`,
    );
    expectHooksMatchSpec(document.body, 'GIT-GRAPH', {
      slots: [
        'ui-git-graph-card__contributors',
        'ui-git-graph-card__contributor',
        'ui-git-graph-card__contributor-avatar',
        'ui-git-graph-card__contributor-name',
        'ui-git-graph-card__contributor-role',
        'ui-git-graph-card__date',
        'ui-git-graph-card__date-icon',
        'ui-git-graph-card__relative-date',
        'ui-git-graph-card__absolute-date',
        'ui-git-graph-card__message',
        'ui-git-graph-card__subject',
        'ui-git-graph-card__body',
        'ui-git-graph-card__stats',
        'ui-git-graph-card__files',
        'ui-git-graph-card__insertions',
        'ui-git-graph-card__deletions',
        'ui-git-graph-card__refs',
        'ui-git-graph-card__hash',
        'ui-git-graph-card__hash-value',
        'ui-git-graph-card__copy',
        'ui-git-graph-card__link',
      ],
    });
    await user.click(within(card).getByRole('button', { name: 'Copy commit hash' }));
    expect(await navigator.clipboard.readText()).toBe('d'.repeat(40));
  });

  it('UIC-GIT-GRAPH-1.4 picks the repository and the branch, and refreshes', async () => {
    const user = userEvent.setup();
    const onRepositoryChange = vi.fn();
    const onBranchChange = vi.fn();
    const onRefresh = vi.fn();
    render(
      <GitGraph
        label="History"
        commits={forkAndMerge}
        repositories={repositories}
        repository="app"
        onRepositoryChange={onRepositoryChange}
        branches={[
          { name: 'main', kind: 'branch', isCurrent: true },
          { name: 'origin/main', kind: 'remote' },
        ]}
        branch="main"
        onBranchChange={onBranchChange}
        onRefresh={onRefresh}
      />,
    );
    const toolbar = document.querySelector('.ui-git-graph__toolbar');
    expect(toolbar).toHaveAttribute('data-placement', 'body');
    await user.click(screen.getByRole('button', { name: 'Repository app' }));
    const repoMenu = await screen.findByRole('menu', { name: 'Repository' });
    expect(within(repoMenu).getByRole('menuitemradio', { name: 'app' })).toBeChecked();
    await user.click(within(repoMenu).getByRole('menuitemradio', { name: 'handbook' }));
    expect(onRepositoryChange).toHaveBeenCalledWith('handbook');

    await user.click(screen.getByRole('button', { name: 'Branch main' }));
    const branchMenu = await screen.findByRole('menu', { name: 'Branch' });
    expect(within(branchMenu).getByRole('group', { name: 'Remote' })).toBeInTheDocument();
    await user.click(within(branchMenu).getByRole('menuitemradio', { name: 'origin/main' }));
    expect(onBranchChange).toHaveBeenLastCalledWith('origin/main');
    await user.click(screen.getByRole('button', { name: 'Branch main' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'All branches' }));
    expect(onBranchChange).toHaveBeenLastCalledWith(null);

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('UIC-GIT-GRAPH-1.4 hides the repository menu with one repository and the branch menu without a handler', () => {
    render(
      <GitGraph
        label="History"
        commits={[]}
        repositories={repositories.slice(0, 1)}
        repository="app"
      />,
    );
    expect(screen.queryByRole('button', { name: /Repository/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Branch/ })).not.toBeInTheDocument();
  });

  it('UIC-GIT-GRAPH-1.4 draws the toolbar in a segment header beside its title', async () => {
    render(
      <DockPanelSegment label="Graph">
        <GitGraph label="History" commits={forkAndMerge} onRefresh={() => {}} />
      </DockPanelSegment>,
    );
    const header = document.querySelector('.ui-dock-panel-segment__actions');
    await waitFor(() =>
      expect(header?.querySelector('.ui-git-graph__toolbar')).toHaveAttribute(
        'data-placement',
        'header',
      ),
    );
    expect(
      within(htmlElement(header)).getByRole('button', { name: 'Refresh' }),
    ).toBeInTheDocument();
  });

  it('UIC-GIT-GRAPH-1.5 shows loading, failure with a retry, and an empty history', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    const { container, rerender } = render(
      <GitGraph label="History" commits={[]} isLoading onRefresh={onRefresh} />,
    );
    const root = container.firstElementChild;
    expect(root).toHaveAttribute('data-loading', 'true');
    expect(screen.getByRole('list', { name: 'History' })).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelector('.ui-git-graph__spinner')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(container.querySelector('.ui-git-graph__status')).not.toBeInTheDocument();

    rerender(<GitGraph label="History" commits={[]} isFailed onRefresh={onRefresh} />);
    expect(root).toHaveAttribute('data-failed', 'true');
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('The history could not be read.');
    await user.click(within(alert).getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expectHooksMatchSpec(container, 'GIT-GRAPH', {
      slots: ['ui-git-graph__status', 'ui-git-graph__retry', 'ui-git-graph__refresh'],
    });

    rerender(<GitGraph label="History" commits={[]} />);
    expect(container.querySelector('.ui-git-graph__status')).toHaveTextContent('No commits');
  });
});
