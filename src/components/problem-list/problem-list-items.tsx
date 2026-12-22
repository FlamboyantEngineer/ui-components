'use client';

import type { RefCallback } from 'react';
import { ErrorGlyph, InfoGlyph, WarningGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings, fieldStrings } from '../../core/strings/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useChunkWindow } from '../../utils/use-chunk-window.js';
import { Button } from '../button/button.js';
import type { FieldSeverity } from '../field/field.js';
import { Icon } from '../icon/icon.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';

/** A problem a problem list shows. */
export interface ProblemListItem {
  /** Unique among the list's problems. */
  id: Key;
  /** What is wrong. */
  message: string;
  /** Defaults to `error`. */
  severity?: FieldSeverity | undefined;
  /** The label of the field or part the problem is about. */
  label?: string | undefined;
  /** The id of the element focused when the reader picks the problem. */
  targetId?: string | undefined;
}

/** A problem as the list draws it, with the way to reach its field when it has one. */
export interface ShownProblem extends ProblemListItem {
  severity: FieldSeverity;
  /** Moves focus to the problem's field; without it the problem is plain text. */
  focus: (() => void) | undefined;
}

export const problemListHooks = createHooks('problem-list', [
  'title',
  'summary',
  'items',
  'item',
  'window',
  'jump',
  'icon',
  'label',
  'message',
]);

const hooks = problemListHooks;

/** The glyph, the severity read aloud, the label and the message of one problem. */
function ProblemText({ problem }: { problem: ShownProblem }) {
  const strings = useText(contentStrings, fieldStrings);
  return (
    <>
      <Icon
        icon={{ error: ErrorGlyph, warning: WarningGlyph, info: InfoGlyph }[problem.severity]}
        className={hooks.slotClass('icon')}
      />
      <VisuallyHidden as="span">{strings.problemSeverityLead(problem.severity)}</VisuallyHidden>{' '}
      {problem.label ? (
        <>
          <span {...hooks.slot('label')}>{problem.label}</span>{' '}
        </>
      ) : null}
      <span {...hooks.slot('message')}>{problem.message}</span>
    </>
  );
}

/** One problem: a button that reaches its field when it can, else plain text. */
function ProblemItem({
  ref,
  problem,
  onAction,
}: {
  ref: RefCallback<Element> | undefined;
  problem: ShownProblem;
  onAction: ((id: Key) => void) | undefined;
}) {
  return (
    <li ref={ref} {...hooks.slot('item', { severity: problem.severity })}>
      {problem.focus || onAction ? (
        <Button
          className={hooks.slotClass('jump')}
          variant="bare"
          onPress={() => {
            problem.focus?.();
            onAction?.(problem.id);
          }}
        >
          <ProblemText problem={problem} />
        </Button>
      ) : (
        <ProblemText problem={problem} />
      )}
    </li>
  );
}

/**
 * The problems. Past 100 they draw in chunks of 50: a chunk away from the view stands in as one
 * item holding its problems' text, a line each, until the reader scrolls near it.
 */
export function ProblemItems({
  problems,
  onAction,
}: {
  problems: readonly ShownProblem[];
  onAction: ((id: Key) => void) | undefined;
}) {
  const strings = useText(contentStrings, fieldStrings);
  const chunks = useChunkWindow({ rows: problems.length });
  const isWindowed = chunks.count > 1;
  const readText = ({ severity, label, message }: ShownProblem) =>
    [strings.problemSeverityLead(severity), label, message].filter(Boolean).join(' ');
  // One flat, keyed list, so a problem that moves to another chunk keeps its element and its focus.
  const items = Array.from({ length: chunks.count }, (_, index) => {
    const { start, end } = chunks.rows(index);
    const shown = problems.slice(start, end);
    if (chunks.isDrawn(index)) {
      return shown.map((problem, at) => (
        <ProblemItem
          key={toKeyIdentity(problem.id)}
          ref={isWindowed ? chunks.watchRow(start + at) : undefined}
          problem={problem}
          onAction={onAction}
        />
      ));
    }
    return [
      <li key={`window ${String(index)}`} ref={chunks.watchChunk(index)} {...hooks.slot('window')}>
        {shown.map(readText).join('\n')}
      </li>,
    ];
  }).flat();
  return <ul {...hooks.slot('items')}>{items}</ul>;
}
