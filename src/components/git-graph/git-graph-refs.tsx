'use client';

import type { GlyphComponent } from '../../core/glyphs.js';
import { mergeClassNames } from '../../core/hooks.js';
import { Glyph, useText } from '../../core/provider.js';
import { gitGraphStrings } from '../../core/strings/index.js';
import { CloudGlyph, GitBranchGlyph, TagGlyph } from '../../core/view-glyphs.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { gitGraphHooks as hooks } from './git-graph-hooks.js';
import type { GitGraphRef, GitGraphRefKind } from './git-graph-model.js';

const refGlyphs = {
  head: GitBranchGlyph,
  branch: GitBranchGlyph,
  remote: CloudGlyph,
  tag: TagGlyph,
} as const satisfies Record<GitGraphRefKind, GlyphComponent>;

interface GitGraphRefsProps {
  refs: readonly GitGraphRef[];
  /** The color slot of the commit's lane, which the refs take. */
  colorSlot: number;
  className?: string | undefined;
  /** The chips repeat words read elsewhere: hide them from assistive technology. */
  isDecorative?: boolean | undefined;
}

/** The refs with the checked-out branch first, as the chips and a row's name list them. */
export function orderGitRefs(refs: readonly GitGraphRef[]): GitGraphRef[] {
  return [
    ...refs.filter((ref) => ref.kind === 'head'),
    ...refs.filter((ref) => ref.kind !== 'head'),
  ];
}

/** The local branch a remote branch tracks by name: `main` for `origin/main`. */
const trackedName = (name: string) => name.slice(name.indexOf('/') + 1);

/**
 * Whether a remote branch only repeats a local branch at the same commit, as `origin/main` beside
 * `main`: its badge then shows the remote's glyph alone.
 */
function isRepeatedRemote(ref: GitGraphRef, refs: readonly GitGraphRef[]): boolean {
  if (ref.kind !== 'remote') return false;
  const local = trackedName(ref.name);
  return refs.some(
    (other) => (other.kind === 'head' || other.kind === 'branch') && other.name === local,
  );
}

/**
 * A commit's branches and tags as badges filled with its lane's color, the checked-out branch
 * first; a remote branch that repeats a local one at the commit shows as its glyph alone.
 */
export function GitGraphRefs({
  refs,
  colorSlot,
  className,
  isDecorative = false,
}: GitGraphRefsProps) {
  const strings = useText(gitGraphStrings);
  const ordered = orderGitRefs(refs);
  return (
    <span
      className={mergeClassNames(hooks.slotClass('refs'), className)}
      aria-hidden={isDecorative || undefined}
    >
      {ordered.map((ref) => {
        const isCompact = isRepeatedRemote(ref, refs);
        return (
          <span
            key={`${ref.kind}:${ref.name}`}
            {...hooks.slot('ref', { kind: ref.kind, color: colorSlot, compact: isCompact })}
            title={isCompact ? ref.name : undefined}
          >
            <Glyph icon={refGlyphs[ref.kind]} className={hooks.slotClass('ref-icon')} />
            {isCompact ? null : (
              <span {...hooks.slot('ref-name')} aria-hidden="true">
                {ref.name}
              </span>
            )}
            {isDecorative ? null : (
              <VisuallyHidden as="span">{strings.gitGraphRef(ref.kind, ref.name)}</VisuallyHidden>
            )}
          </span>
        );
      })}
    </span>
  );
}
