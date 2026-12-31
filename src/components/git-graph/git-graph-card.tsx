'use client';

import { useTimeZone } from '../../core/clock.js';
import { ClockGlyph } from '../../core/glyphs.js';
import { Glyph, useText } from '../../core/provider.js';
import { gitGraphStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { formatAbsoluteTime } from '../../utils/relative-time.js';
import { Avatar } from '../avatar/avatar.js';
import { CopyButton } from '../copy-button/copy-button.js';
import { Link } from '../link/link.js';
import { RelativeTime } from '../relative-time/relative-time.js';
import { gitGraphCardHooks as hooks } from './git-graph-hooks.js';
import type {
  GitGraphChangeStats,
  GitGraphCommit,
  GitGraphCommitLink,
  GitGraphPerson,
} from './git-graph-model.js';
import { GitGraphRefs } from './git-graph-refs.js';

type GitGraphRole = 'author' | 'coAuthor' | 'committer';

interface Contributor {
  person: GitGraphPerson;
  role: GitGraphRole;
}

/** The date reads relative to now for this many days, as `5 weeks ago`, before the full date. */
const RELATIVE_DAYS = 3650;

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

/** When the author made the change: relative to now, then the date and time in full. */
function AuthorDate({ date }: { date: string }) {
  const strings = useText(gitGraphStrings);
  const { locale } = useLocale();
  const timeZone = useTimeZone();
  const absolute = formatAbsoluteTime(date, locale, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone,
  });
  return (
    <span {...hooks.slot('date')}>
      <Glyph icon={ClockGlyph} className={hooks.slotClass('date-icon')} />
      <RelativeTime
        className={hooks.slotClass('relative-date')}
        value={date}
        fallbackAfterDays={RELATIVE_DAYS}
      />
      {absolute ? (
        <span {...hooks.slot('absolute-date')}>{strings.gitGraphDate(absolute)}</span>
      ) : null}
    </span>
  );
}

function ContributorRow({ person, role, date }: Contributor & { date: string }) {
  const strings = useText(gitGraphStrings);
  return (
    <li {...hooks.slot('contributor', { role: role === 'coAuthor' ? 'co-author' : role })}>
      <Avatar
        className={hooks.slotClass('contributor-avatar')}
        name={person.name}
        src={person.avatarSrc}
        colorKey={person.email ?? person.name}
        size="xs"
        decorative
      />
      {person.email ? (
        <Link
          className={hooks.slotClass('contributor-name')}
          href={`mailto:${person.email}`}
          underline="hover"
        >
          {person.name}
        </Link>
      ) : (
        <span {...hooks.slot('contributor-name')}>{person.name}</span>
      )}
      {role === 'author' ? (
        <AuthorDate date={date} />
      ) : (
        <span {...hooks.slot('contributor-role')}>{strings.gitGraphRoleNote(role)}</span>
      )}
    </li>
  );
}

/** How many files and lines the commit changed, the lines in the colors of a diff. */
function ChangeStats({ stats }: { stats: GitGraphChangeStats }) {
  const strings = useText(gitGraphStrings);
  const parts = [
    <span key="files" {...hooks.slot('files')}>
      {strings.gitGraphFilesChanged(stats.files)}
    </span>,
    ...(stats.insertions > 0
      ? [
          <span key="insertions" {...hooks.slot('insertions')}>
            {strings.gitGraphInsertions(stats.insertions)}
          </span>,
        ]
      : []),
    ...(stats.deletions > 0
      ? [
          <span key="deletions" {...hooks.slot('deletions')}>
            {strings.gitGraphDeletions(stats.deletions)}
          </span>,
        ]
      : []),
  ];
  return (
    <p {...hooks.slot('stats')}>
      {parts.flatMap((part, index) => (index === 0 ? [part] : [', ', part]))}
    </p>
  );
}

interface GitGraphCardProps {
  commit: GitGraphCommit;
  colorSlot: number;
  link: GitGraphCommitLink | undefined;
}

/**
 * What a commit's hover card shows, as VS Code's graph does: the author with when, each co-author
 * and the committer, the whole message, how much it changed, its refs, and the short hash with a
 * button that copies the full one, then a link to the commit's page when the host has one.
 */
export function GitGraphCard({ commit, colorSlot, link }: GitGraphCardProps) {
  const strings = useText(gitGraphStrings);
  const contributors = listContributors(commit);
  const refs = commit.refs ?? [];
  return (
    <div {...hooks.root()}>
      <ul {...hooks.slot('contributors')} aria-label={strings.gitGraphContributors}>
        {contributors.map((contributor) => (
          <ContributorRow
            key={`${contributor.role}:${contributor.person.name}`}
            {...contributor}
            date={commit.date}
          />
        ))}
      </ul>
      <div {...hooks.slot('message')}>
        <p {...hooks.slot('subject')}>{commit.subject}</p>
        {commit.body ? <p {...hooks.slot('body')}>{commit.body}</p> : null}
      </div>
      {commit.stats ? <ChangeStats stats={commit.stats} /> : null}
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
        {link ? (
          <Link className={hooks.slotClass('link')} href={link.href} underline="hover" isExternal>
            {link.label}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
