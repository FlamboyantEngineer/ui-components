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

/** A commit's branches and tags as chips in its lane's color, the checked-out branch first. */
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
      {ordered.map((ref) => (
        <span
          key={`${ref.kind}:${ref.name}`}
          {...hooks.slot('ref', { kind: ref.kind, color: colorSlot })}
        >
          <Glyph icon={refGlyphs[ref.kind]} className={hooks.slotClass('ref-icon')} />
          <span {...hooks.slot('ref-name')} aria-hidden="true">
            {ref.name}
          </span>
          {isDecorative ? null : (
            <VisuallyHidden as="span">{strings.gitGraphRef(ref.kind, ref.name)}</VisuallyHidden>
          )}
        </span>
      ))}
    </span>
  );
}
