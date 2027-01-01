'use client';

// The row of an item that is not there yet: first under its parent, with a field for its name
// (UIC-TREE-10).
import {
  type JSX,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CheckGlyph, CloseGlyph } from '../../core/glyphs.js';
import { Input, TreeItem, TreeItemContent } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useLatest } from '../../utils/use-latest.js';
import { Button } from '../button/button.js';
import { Icon, toIconProps } from '../icon/icon.js';
import { InlineError } from '../inline-error/inline-error.js';
import { Stack } from '../layout/layout.js';
import { treeHooks as hooks } from './tree-hooks.js';
import { getLevelStyle, treeDraftKey } from './tree-level.js';
import type { TreeDraft, TreeProps } from './tree-props.js';

/** What the draft row keeps while a virtualized tree unmounts it: the text and a hidden error. */
interface DraftMemory {
  /** The parent the draft showed under: a draft under another one starts afresh. */
  session: string | null;
  text: string;
  isErrorHidden: boolean;
}

/** The place a draft shows at, which tells one draft from the next. */
export const toDraftSession = ({ parentId }: TreeDraft) =>
  parentId === null || parentId === undefined ? 'top' : toKeyIdentity(parentId);

/** What the draft row starts from: its last text under the same parent, else the draft's own. */
function recall(memory: DraftMemory, draft: TreeDraft): DraftMemory {
  const session = toDraftSession(draft);
  if (memory.session === session) return memory;
  return { session, text: draft.defaultText ?? '', isErrorHidden: false };
}

/** What the tree does with the draft row, shared by the row and the tree's key handling. */
interface TreeDraftController {
  memory: RefObject<DraftMemory>;
  /** Keeps what the row shows, and tells the drawn row. */
  remember: (next: DraftMemory) => void;
  /** Tells `listener` each change the controller remembers; returns how to stop. */
  subscribe: (listener: (memory: DraftMemory) => void) => () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  /** Reports the trimmed name; a blank one reports nothing. */
  create: (text: string) => void;
  cancel: () => void;
}

/** The draft row, while the owner holds a draft. */
export interface TreeDraftModel {
  draft: TreeDraft;
  controller: TreeDraftController;
  /** The row the draft shows under, or `null` at the top of the tree. */
  parentId: TreeDraft['parentId'];
  element: ReactElement;
  /** Whether a key comes from the name field. */
  isEditorEvent: (event: KeyboardEvent<HTMLElement>) => boolean;
  /** Handles a key typed in the name field; no key there reaches the tree. */
  onEditorKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/** A row no key lands on: React Aria keeps it disabled, yet it reads and draws as enabled. */
function renderDraftRow(domProps: JSX.IntrinsicElements['div']) {
  return (
    <div {...domProps} aria-disabled={undefined} data-disabled={undefined} data-draft="true" />
  );
}

/** The create and cancel buttons, while the draft asks for them. */
function TreeDraftButtons(props: {
  buttons: NonNullable<TreeDraft['buttons']>;
  text: string;
  controller: TreeDraftController;
}) {
  const { buttons, text, controller } = props;
  return (
    <span {...hooks.slot('draft-buttons')}>
      <Button
        icon={CheckGlyph}
        label={buttons.create}
        size="sm"
        variant="ghost"
        isDisabled={text.trim() === ''}
        onPress={() => controller.create(text)}
      />
      <Button
        icon={CloseGlyph}
        label={buttons.cancel}
        size="sm"
        variant="ghost"
        onPress={controller.cancel}
      />
    </span>
  );
}

/** The draft's icon, name field, error and buttons, in a row's place. */
function TreeDraftContent(props: {
  draft: TreeDraft;
  controller: TreeDraftController;
  hasStateMark: boolean;
}) {
  const { draft, controller } = props;
  const errorId = useId();
  const [memory, setMemory] = useState(() => recall(controller.memory.current, draft));
  useEffect(() => controller.subscribe(setMemory), [controller]);
  const update = (text: string) => controller.remember({ ...memory, text, isErrorHidden: true });
  const error = memory.isErrorHidden ? null : (draft.error ?? null);
  // A refused name takes the focus back to the field, from the create button too.
  useEffect(() => {
    if (error) controller.inputRef.current?.focus();
  }, [error, draft, controller]);
  return (
    <>
      <span {...hooks.slot('expand-spacer')} aria-hidden="true" />
      {props.hasStateMark ? <span {...hooks.slot('state-mark')} aria-hidden="true" /> : null}
      {draft.icon ? (
        <Icon {...toIconProps(draft.icon)} className={hooks.slotClass('icon')} />
      ) : null}
      <Stack space="xs" className={hooks.slotClass('label')}>
        <Input
          ref={controller.inputRef}
          className={hooks.slotClass('rename-input')}
          aria-label={draft.label}
          placeholder={draft.placeholder}
          value={memory.text}
          onChange={(event) => update(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onFocus={(event) => event.currentTarget.select()}
        />
        {error ? (
          <InlineError id={errorId} className={hooks.slotClass('rename-error')}>
            {error}
          </InlineError>
        ) : null}
      </Stack>
      {draft.buttons ? (
        <TreeDraftButtons buttons={draft.buttons} text={memory.text} controller={controller} />
      ) : null}
    </>
  );
}

/** The draft as a row of React Aria's collection, at its parent's level plus one. */
function TreeDraftRow(props: {
  draft: TreeDraft;
  controller: TreeDraftController;
  hasStateMark: boolean;
}) {
  return (
    <TreeItem
      id={treeDraftKey}
      textValue={props.draft.label}
      className={hooks.slotClass('item')}
      style={getLevelStyle}
      render={renderDraftRow}
    >
      <TreeItemContent>{() => <TreeDraftContent {...props} />}</TreeItemContent>
    </TreeItem>
  );
}

/** The controller of the owner's draft, the same for every draft the owner holds. */
function useDraftController(onDraftAction: TreeProps<never>['onDraftAction']) {
  const latest = useLatest(onDraftAction);
  const memory = useRef<DraftMemory>({ session: null, text: '', isErrorHidden: false });
  const inputRef = useRef<HTMLInputElement>(null);
  return useMemo<TreeDraftController>(() => {
    const listeners = new Set<(next: DraftMemory) => void>();
    const remember = (next: DraftMemory) => {
      memory.current = next;
      for (const listener of listeners) listener(next);
    };
    return {
      memory,
      inputRef,
      remember,
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      create(text) {
        const name = text.trim();
        if (name === '') return;
        // A name tried again shows what the owner says of it, though the reader typed since.
        remember({ ...memory.current, isErrorHidden: false });
        latest.current?.({ type: 'create', name });
      },
      cancel: () => latest.current?.({ type: 'cancel' }),
    };
  }, [latest]);
}

/**
 * The owner's draft as a row the tree draws first under its parent, and the keys of its name
 * field: Enter creates, Escape cancels, and no key typed there reaches the tree.
 */
export function useTreeDraft(
  options: Pick<TreeProps<never>, 'draft' | 'onDraftAction'> & { hasStateMark: boolean },
): TreeDraftModel | null {
  const { draft, hasStateMark } = options;
  const controller = useDraftController(options.onDraftAction);
  return useMemo(() => {
    if (!draft) return null;
    const { inputRef } = controller;
    return {
      draft,
      controller,
      parentId: draft.parentId ?? null,
      element: <TreeDraftRow draft={draft} controller={controller} hasStateMark={hasStateMark} />,
      isEditorEvent: (event) => event.target === inputRef.current,
      onEditorKeyDown(event) {
        event.stopPropagation();
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        if (isComposingKey(event.nativeEvent)) return;
        event.preventDefault();
        if (event.key === 'Enter') controller.create(inputRef.current?.value ?? '');
        else controller.cancel();
      },
    };
  }, [draft, controller, hasStateMark]);
}
