# Git Graph

`GitGraph` draws a commit history after the source control graph of a code editor: one 22 pixel row per commit, with colored lanes that fork and merge, a node per commit, its subject, its author and chips for the branches and tags at it. Hovering or focusing a row opens a card (a [Hover Card](HOVER-CARD.md) preview) with the contributors, the date, the whole message, the refs and the short hash with a [Copy Button](COPY-BUTTON.md) for the full one. A toolbar picks one of the open repositories and a branch, and refreshes. It fills any container; its default home is a [Dock Panel](DOCK-PANEL.md) segment (UIC-DOCK-PANEL-1.9). The graph draws commits it is given; reading them is separate: `readGitLog` and `readGitBranches` read Git's own output, `createGitLogSource` runs Git through a host's runner, and `useGitGraphController` reads the shown repository through any `GitGraphSource` and hands the graph what to draw.

## UIC-GIT-GRAPH-1 - Graph

### UIC-GIT-GRAPH-1.1 - Order and lanes

The graph shall list the commits it is given in any order with each commit before its parents, newest first among those that may come next (`orderGitCommits`, as `git log --date-order` orders them); a commit whose hash repeats keeps its first entry. `layoutGitGraph` lays them out in lanes counted from 0 at the start edge: a commit takes the leftmost lane waiting for it, or the first free one; every other lane waiting for it ends in its node; its first parent continues its lane, and each other parent joins the lane already waiting for it or opens a new lane after the commit's. A new lane takes the next color slot, and every line and node keeps its lane's slot, which the graph publishes modulo `colorCount` (10 by default) as `data-color`. A parent outside the list draws its lane off the end.

Implementation: `src/components/git-graph/git-graph-model.ts`, `src/components/git-graph/git-graph.tsx`
Verification: `src/components/git-graph/git-graph-model.test.ts`, `src/components/git-graph/git-graph.test.tsx`

### UIC-GIT-GRAPH-1.2 - Rows

The `ui-git-graph` root shall hold a list (`__list`) named by `label` with a `__row` item per commit, publishing its lane's `data-color`, `data-merge` for a commit with more than one parent and `data-head` for the checked-out commit. Each row holds one button (`__commit`) with the graph cell (`__graph`, a decorative SVG in lane units, sized by its height, publishing its `data-width` in lanes), whose `__line` paths publish `data-kind` (`pass` across the row, `in` into the node, `out` from the node) and `data-color`, and whose `__node` circle publishes `data-color`, `data-merge` and `data-head`; then the subject (`__message`), the author's name (`__author`) and, when it has refs, the chips (`__refs`). A merge's button also reads the provider's `gitGraphMerge` text, visually hidden. Each chip (`__ref`) publishes `data-kind` (`head`, `branch`, `remote` or `tag`) and the row's `data-color`, and holds the kind's glyph (`git-branch`, `cloud` or `tag`, `__ref-icon`), the name (`__ref-name`, hidden from assistive technology) and the provider's `gitGraphRef` text, visually hidden; the checked-out branch comes first. Pressing a row, Enter or Space reports its commit through `onCommitAction`. Up and Down move focus to the previous and next row, Home and End to the first and the last. In the reference sheet the lanes are two pixel strokes in the category colors, a commit a filled dot, a merge a ring and the checked-out commit a thick ring, the subject is ellipsized first after the author, the refs sit at the row's end, and the checked-out branch's chip is tinted with its lane color.

Implementation: `src/components/git-graph/git-graph.tsx`, `src/components/git-graph/git-graph-cell.tsx`, `src/components/git-graph/git-graph-refs.tsx`, `labs/reference/git-graph.css`
Verification: `src/components/git-graph/git-graph.test.tsx`, `e2e/git-graph.spec.ts`

### UIC-GIT-GRAPH-1.3 - Commit card

Hovering a row, or focusing it, shall open its card after the hover card delay, a `ui-git-graph-card` named by the subject: a summary (`__summary`) with the author's decorative avatar (`__avatar`), the provider's `gitGraphContributorSummary` text from the author and the number of other contributors (`__headline`), and the date as a relative time (`__date`); the subject (`__subject`) and the rest of the message (`__body`, when there is one); the contributors (`__contributors`, a group named by the provider's `gitGraphContributors` text, which `__contributors-title` shows) as one `__contributor` per person, publishing `data-role` (`author`, `co-author` or `committer`), with a decorative avatar (`__contributor-avatar`), the name (`__contributor-name`), the address (`__contributor-email`, when known) and the provider's `gitGraphRole` text (`__contributor-role`); the refs (`__refs`), when there are any; and the hash row (`__hash`) with the first seven characters of the hash (`__hash-value`) and a `CopyButton` (`__copy`) named by the provider's `gitGraphCopyHash` text that copies the full hash. A person listed twice (an author who also committed, a co-author named again) appears once, in the first role.

Implementation: `src/components/git-graph/git-graph-card.tsx`, `labs/reference/git-graph.css`
Verification: `src/components/git-graph/git-graph.test.tsx`, `e2e/git-graph.spec.ts`

### UIC-GIT-GRAPH-1.4 - Toolbar

The toolbar (`__toolbar`) shall hold, with more than one repository in `repositories`, a menu button (`__repository`, a `DropdownMenu`) showing the shown repository's label, named by the provider's `gitGraphRepository` text, whose menu lists the repositories with the shown one checked and reports a choice through `onRepositoryChange`; with `onBranchChange`, a menu button (`__branch`) showing the `branch` or the provider's `gitGraphAllBranches` text, named by `gitGraphBranch`, whose menu offers every branch first, then `branches` in a local and a remote section headed by `gitGraphLocalBranches` and `gitGraphRemoteBranches`, filterable above ten branches, and reports the branch, or `null` for every branch; a spinner (`__spinner`) while `isLoading`; and with `onRefresh`, a refresh button (`__refresh`) named by `gitGraphRefresh`, refused while loading. Inside a container that offers a header slot (a `DockPanelSegment`), the toolbar draws there, beside the title, and publishes `data-placement="header"`; elsewhere it heads the graph with `data-placement="body"`.

Implementation: `src/components/git-graph/git-graph-toolbar.tsx`, `src/utils/header-slot.ts`, `labs/reference/git-graph.css`
Verification: `src/components/git-graph/git-graph.test.tsx`, `e2e/git-graph.spec.ts`

### UIC-GIT-GRAPH-1.5 - Loading, failure and empty states

While `isLoading` the root shall publish `data-loading` and the list `aria-busy`. With `isFailed` the root publishes `data-failed` and a `__status` alert reads the provider's `gitGraphLoadFailed` text with a retry button (`__retry`, the `gitGraphRefresh` text) that calls `onRefresh`. Neither loading nor failed, without commits a `__status` element reads `gitGraphEmpty`.

Implementation: `src/components/git-graph/git-graph.tsx`
Verification: `src/components/git-graph/git-graph.test.tsx`

### UIC-GIT-GRAPH-1.6 - Hooks and caller attributes

`GitGraph` shall carry the hooks below on its root `<div>`, append the caller's `className`, and forward caller `data-*` attributes, `id` and `ref` to it.

Implementation: `src/components/git-graph/git-graph.tsx`
Verification: `src/components/git-graph/git-graph.test.tsx`

## UIC-GIT-GRAPH-2 - Reading a repository

### UIC-GIT-GRAPH-2.1 - Git output

`readGitLog` shall read the output of `git log --decorate=full --format=<GIT_GRAPH_LOG_FORMAT>`, whose records start with the record separator and whose fields the unit separator divides, into commits: hash, parents, author name, address and ISO date, subject, the body without its `Co-authored-by:` trailers, the people those trailers name as `coAuthors`, the committer when it is not the author, and the refs of `%D` (`HEAD -> refs/heads/<name>` as `head`, `refs/heads/` as `branch`, `refs/remotes/` as `remote`, leaving out each remote's `HEAD`, and `tag: refs/tags/` as `tag`). A record without a hexadecimal hash is skipped. `readGitBranches` reads `git for-each-ref --format=<GIT_GRAPH_BRANCH_FORMAT> refs/heads refs/remotes` into local branches, the checked-out one `isCurrent`, then remote ones.

Implementation: `src/components/git-graph/git-log.ts`
Verification: `src/components/git-graph/git-log.test.ts`

### UIC-GIT-GRAPH-2.2 - Sources

A `GitGraphSource` shall read a repository's branches (`readBranches`) and commits (`readCommits` with a `branch`, or `null` for every branch, and a `limit`). `createGitLogSource` builds one from a host's `GitCommandRunner`, which runs `git` with arguments in a repository and resolves with its output: `for-each-ref` for the branches and `log --date-order --decorate=full --max-count=<limit>` with `--all`, or `--end-of-options` and the branch, so a branch name never reads as an option.

Implementation: `src/components/git-graph/git-log.ts`
Verification: `src/components/git-graph/git-log.test.ts`

### UIC-GIT-GRAPH-2.3 - Controller

`useGitGraphController` shall take a `source`, the open `repositories`, a `defaultRepository` (the first by default) and a `limit` (200 by default), and return the `GitGraph` props `commits`, `repositories`, `repository`, `onRepositoryChange`, `branches`, `branch`, `onBranchChange`, `onRefresh`, `isLoading` and `isFailed`. It reads the shown repository's branches and commits whenever the repository, its branch or a refresh asks for them, and drops a read that a later one replaced. Each repository keeps its own branch and its last history, so switching back shows that history at once while it is read again; `isLoading` holds until the read for the current branch and refresh settles, and a refused read sets `isFailed`.

Implementation: `src/components/git-graph/use-git-graph-controller.ts`
Verification: `src/components/git-graph/use-git-graph-controller.test.tsx`

## Hooks

| Hook                                    | Kind      | Values                                                 | Description                                                                                   |
| --------------------------------------- | --------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `ui-git-graph`                          | root      |                                                        | The graph's `<div>`.                                                                          |
| `ui-git-graph__toolbar`                 | slot      |                                                        | The repository and branch menus, the spinner and the refresh button.                          |
| `ui-git-graph__repository`              | slot      |                                                        | The repository menu's button (also `ui-dropdown-menu-trigger`).                               |
| `ui-git-graph__branch`                  | slot      |                                                        | The branch menu's button (also `ui-dropdown-menu-trigger`).                                   |
| `ui-git-graph__spinner`                 | slot      |                                                        | The spinner while the history loads (also `ui-spinner`).                                      |
| `ui-git-graph__refresh`                 | slot      |                                                        | The refresh button (also `ui-button`).                                                        |
| `ui-git-graph__status`                  | slot      |                                                        | The empty or failure message.                                                                 |
| `ui-git-graph__retry`                   | slot      |                                                        | The retry button after a failure (also `ui-button`).                                          |
| `ui-git-graph__list`                    | slot      |                                                        | The list of rows.                                                                             |
| `ui-git-graph__row`                     | slot      |                                                        | One commit's list item.                                                                       |
| `ui-git-graph__commit`                  | slot      |                                                        | The row's button (also `ui-preview-trigger`).                                                 |
| `ui-git-graph__graph`                   | slot      |                                                        | The row's lane cell, an SVG.                                                                  |
| `ui-git-graph__line`                    | slot      |                                                        | A lane line in the cell.                                                                      |
| `ui-git-graph__node`                    | slot      |                                                        | The commit's node in the cell.                                                                |
| `ui-git-graph__message`                 | slot      |                                                        | The subject.                                                                                  |
| `ui-git-graph__author`                  | slot      |                                                        | The author's name.                                                                            |
| `ui-git-graph__refs`                    | slot      |                                                        | The ref chips.                                                                                |
| `ui-git-graph__ref`                     | slot      |                                                        | One ref chip.                                                                                 |
| `ui-git-graph__ref-icon`                | slot      |                                                        | A chip's glyph.                                                                               |
| `ui-git-graph__ref-name`                | slot      |                                                        | A chip's name.                                                                                |
| `ui-git-graph-card`                     | root      |                                                        | A commit's card.                                                                              |
| `ui-git-graph-card__summary`            | slot      |                                                        | The avatar, the contributors in short and the date.                                           |
| `ui-git-graph-card__avatar`             | slot      |                                                        | The author's avatar (also `ui-avatar`).                                                       |
| `ui-git-graph-card__headline`           | slot      |                                                        | The author and how many others contributed.                                                   |
| `ui-git-graph-card__date`               | slot      |                                                        | The date (also `ui-relative-time`).                                                           |
| `ui-git-graph-card__subject`            | slot      |                                                        | The subject.                                                                                  |
| `ui-git-graph-card__body`               | slot      |                                                        | The rest of the message.                                                                      |
| `ui-git-graph-card__contributors`       | slot      |                                                        | The contributors group.                                                                       |
| `ui-git-graph-card__contributors-title` | slot      |                                                        | The group's visible title.                                                                    |
| `ui-git-graph-card__contributor`        | slot      |                                                        | One person.                                                                                   |
| `ui-git-graph-card__contributor-avatar` | slot      |                                                        | The person's avatar (also `ui-avatar`).                                                       |
| `ui-git-graph-card__contributor-name`   | slot      |                                                        | The person's name.                                                                            |
| `ui-git-graph-card__contributor-email`  | slot      |                                                        | The person's address.                                                                         |
| `ui-git-graph-card__contributor-role`   | slot      |                                                        | What the person did.                                                                          |
| `ui-git-graph-card__refs`               | slot      |                                                        | The card's ref chips (also `ui-git-graph__refs`).                                             |
| `ui-git-graph-card__hash`               | slot      |                                                        | The short hash and the copy button.                                                           |
| `ui-git-graph-card__hash-value`         | slot      |                                                        | The short hash.                                                                               |
| `ui-git-graph-card__copy`               | slot      |                                                        | The copy button (also `ui-copy-button`).                                                      |
| `data-color`                            | attribute |                                                        | On a row, line, node or chip, its lane's color slot, an integer from `0` to `colorCount - 1`. |
| `data-kind`                             | attribute | `pass`, `in`, `out`, `head`, `branch`, `remote`, `tag` | On a line, how it crosses the row; on a chip, the ref's kind.                                 |
| `data-width`                            | attribute |                                                        | On the cell, its width in lanes.                                                              |
| `data-role`                             | attribute | `author`, `co-author`, `committer`                     | On a contributor, what the person did.                                                        |
| `data-placement`                        | attribute | `header`, `body`                                       | On the toolbar, where it draws.                                                               |
| `data-merge`                            | state     | `true`                                                 | On a row or node, the commit has more than one parent.                                        |
| `data-head`                             | state     | `true`                                                 | On a row or node, the commit is checked out.                                                  |
| `data-loading`                          | state     | `true`                                                 | The history is being read.                                                                    |
| `data-failed`                           | state     | `true`                                                 | On the root and the status, the history could not be read.                                    |
