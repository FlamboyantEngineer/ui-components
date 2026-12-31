'use client';

import { useText } from '../../core/provider.js';
import { gitGraphStrings } from '../../core/strings/index.js';
import { Avatar } from '../avatar/avatar.js';
import { CopyButton } from '../copy-button/copy-button.js';
import { RelativeTime } from '../relative-time/relative-time.js';
import { gitGraphCardHooks as hooks } from './git-graph-hooks.js';
import type { GitGraphCommit, GitGraphPerson } from './git-graph-model.js';
import { GitGraphRefs } from './git-graph-refs.js';

type GitGraphRole = 'author' | 'coAuthor' | 'committer';

interface Contributor {
  person: GitGraphPerson;
  role: GitGraphRole;
}

/** How many characters of a hash the card shows. */
const SHORT_HASH = 7;

/** The author, then each co-author and the committer, once each by address or name. */
function listContributors(commit: GitGraphCommit): Contributor[] {
  const all: Contributor[] = [
    { person: commit.author, role: 'author' },
    ...(commit.coAuthors ?? []).map((person) => ({ person, role: 'coAuthor' as const })),
    ...(commit.committer ? [{ person: commit.committer, role: 'committer' as const }] : []),
  ];
  const seen = new Set<string>();
  return all.filter(({ person }) => {
    const id = (person.email ?? person.name).toLowerCase();
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function ContributorRow({ person, role }: Contributor) {
  const strings = useText(gitGraphStrings);
  return (
    <li {...hooks.slot('contributor', { role: role === 'coAuthor' ? 'co-author' : role })}>
      <Avatar
        className={hooks.slotClass('contributor-avatar')}
        name={person.name}
        src={person.avatarSrc}
        colorKey={person.email ?? person.name}
        size="sm"
        decorative
      />
      <span {...hooks.slot('contributor-name')}>{person.name}</span>
      {person.email ? <span {...hooks.slot('contributor-email')}>{person.email}</span> : null}
      <span {...hooks.slot('contributor-role')}>{strings.gitGraphRole(role)}</span>
    </li>
  );
}

interface GitGraphCardProps {
  commit: GitGraphCommit;
  colorSlot: number;
}

/**
 * What a commit's hover card shows: who contributed and when, the whole message, the people with
 * their roles, the refs, and the short hash with a button that copies the full one.
 */
export function GitGraphCard({ commit, colorSlot }: GitGraphCardProps) {
  const strings = useText(gitGraphStrings);
  const contributors = listContributors(commit);
  const refs = commit.refs ?? [];
  return (
    <div {...hooks.root()}>
      <div {...hooks.slot('summary')}>
        <Avatar
          className={hooks.slotClass('avatar')}
          name={commit.author.name}
          src={commit.author.avatarSrc}
          colorKey={commit.author.email ?? commit.author.name}
          size="sm"
          decorative
        />
        <span {...hooks.slot('headline')}>
          {strings.gitGraphContributorSummary(commit.author.name, contributors.length - 1)}
        </span>
        <RelativeTime className={hooks.slotClass('date')} value={commit.date} showTooltip />
      </div>
      <p {...hooks.slot('subject')}>{commit.subject}</p>
      {commit.body ? <p {...hooks.slot('body')}>{commit.body}</p> : null}
      <div {...hooks.slot('contributors')} role="group" aria-label={strings.gitGraphContributors}>
        <span {...hooks.slot('contributors-title')} aria-hidden="true">
          {strings.gitGraphContributors}
        </span>
        <ul>
          {contributors.map((contributor) => (
            <ContributorRow
              key={`${contributor.role}:${contributor.person.name}`}
              {...contributor}
            />
          ))}
        </ul>
      </div>
      {refs.length > 0 ? (
        <GitGraphRefs refs={refs} colorSlot={colorSlot} className={hooks.slotClass('refs')} />
      ) : null}
      <div {...hooks.slot('hash')}>
        <code {...hooks.slot('hash-value')} title={commit.hash}>
          {commit.hash.slice(0, SHORT_HASH)}
        </code>
        <CopyButton
          className={hooks.slotClass('copy')}
          value={commit.hash}
          label={strings.gitGraphCopyHash}
          size="sm"
        />
      </div>
    </div>
  );
}
