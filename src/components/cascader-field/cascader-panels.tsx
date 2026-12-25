'use client';

import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRightGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { commonStrings, contentStrings, pickerStrings } from '../../core/strings/index.js';
import { ListBox, ListBoxItem, Text, useLocale } from '../../primitives/index.js';
import { readInlineKeys } from '../../utils/arrow-keys.js';
import { containsFocus } from '../../utils/composed-focus.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { isElement } from '../../utils/is-element.js';
import { hasCommandModifier } from '../../utils/is-free-edit-key.js';
import { ListVirtualizer } from '../../utils/list-virtualizer.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useHighlightKeptInView } from '../../utils/use-highlight-kept-in-view.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { Button } from '../button/button.js';
import { pickerListLayout, PickerOptionContent, usePickerVirtualized } from '../field/field.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { cascaderFieldHooks as hooks } from './cascader-field-hooks.js';
import { type CascaderOption, isCascaderBranch } from './cascader-options.js';

/** One level of the open cascader: the options under the active option of the level before. */
export interface CascaderPanelModel {
  /** 0 for the top-level options. */
  level: number;
  /** Identifies the branch whose options the panel shows. */
  branch: string;
  /** Names the panel's listbox: the field's label at the top, else the parent option's label. */
  label: string;
  /** The level's options; empty while they load or after they failed. */
  options: readonly CascaderOption[];
  status: 'ready' | 'loading' | 'failed';
  /** The option of this level on the active path. */
  activeKey: Key | null;
}

/** The option to focus once it is drawn: a level's given option, or its first enabled one. */
export interface CascaderFocusRequest {
  level: number;
  key: Key | null;
}

interface CascaderPanelsProps {
  panels: readonly CascaderPanelModel[];
  /** Opens a branch or chooses a leaf. */
  onActivate: (level: number, option: CascaderOption) => void;
  /** Goes back from a level to the option that opened it. */
  onBack: (level: number) => void;
  onRetry: (level: number) => void;
  focus: CascaderFocusRequest | null;
  /** Called once the requested option has focus. */
  onFocused: () => void;
}

/** Whether a level offers the option, drawn or not. */
function hasOption(panel: CascaderPanelModel | undefined, key: Key | null): boolean {
  return key !== null && panel?.options.some((option) => option.id === key) === true;
}

/** The element of an option a level has drawn. */
function findOption(panel: Element, key: Key | null): HTMLElement | undefined {
  if (key === null) return undefined;
  const wanted = toCollectionKey(key);
  const options = panel.querySelectorAll<HTMLElement>('[role="option"]');
  return [...options].find((option) => option.dataset.key === wanted);
}

function CascaderOptionRow({ id, option }: { id: string; option: CascaderOption }) {
  const strings = useText(commonStrings, contentStrings, pickerStrings);
  const isBranch = isCascaderBranch(option);
  return (
    <ListBoxItem
      id={id}
      textValue={option.label}
      isDisabled={option.isDisabled}
      {...hooks.slot('option', { branch: isBranch })}
    >
      <PickerOptionContent option={option} hooks={hooks} />
      {isBranch ? (
        <>
          <Glyph icon={ChevronRightGlyph} className={hooks.slotClass('branch-icon')} />
          {/* Describes the option, outside its name, as one that opens a level of its own. */}
          <Text slot="description" hidden>
            {strings.cascaderOpensLevel}
          </Text>
        </>
      ) : null}
    </ListBoxItem>
  );
}

/**
 * Scrolls a virtualized level that opens beside the focused one to its active option, which only a
 * level that takes focus does by itself. Returns the listbox's ref.
 */
function useActiveOptionRevealed(panel: CascaderPanelModel, isEnabled: boolean) {
  const listRef = useRef<HTMLDivElement>(null);
  const { options, activeKey } = panel;
  const reveal = useLatest(() => {
    const list = listRef.current;
    const index = options.findIndex((option) => option.id === activeKey);
    if (!list || index < 0) return;
    const { estimatedRowSize } = pickerListLayout;
    list.scrollTop = (index + 0.5) * estimatedRowSize - list.clientHeight / 2;
  });
  useEffect(() => {
    const view = listRef.current?.ownerDocument.defaultView;
    if (!isEnabled || !view) return undefined;
    // The options are laid out after the list's first commit.
    const frame = view.requestAnimationFrame(() => reveal.current());
    return () => view.cancelAnimationFrame(frame);
  }, [isEnabled, reveal]);
  return listRef;
}

/**
 * A level's listbox, which renders only the options in view past 100. Drawn while its focus is requested, it focuses
 * its active or first option.
 */
function CascaderListBox({
  panel,
  isFocusRequested,
  onActivate,
}: {
  panel: CascaderPanelModel;
  isFocusRequested: boolean;
  onActivate: (level: number, option: CascaderOption) => void;
}) {
  const strings = useText(commonStrings, contentStrings, pickerStrings);
  // React Aria reads autoFocus again until the items arrive, so it keeps its value from mounting.
  const [autoFocus] = useState<'first' | undefined>(isFocusRequested ? 'first' : undefined);
  const isVirtualized = usePickerVirtualized(undefined, { count: panel.options.length });
  const highlightRef = useHighlightKeptInView(isVirtualized);
  const revealRef = useActiveOptionRevealed(panel, isVirtualized && autoFocus === undefined);
  const items = useMemo(
    () => panel.options.map((option) => ({ id: toCollectionKey(option.id), option })),
    [panel.options],
  );
  const list = (
    <ListBox
      ref={useMergedRefs(highlightRef, revealRef)}
      {...hooks.slot('listbox', { virtualized: isVirtualized })}
      aria-label={panel.label}
      autoFocus={autoFocus}
      // Escape closes the panels instead of clearing a level's active option.
      escapeKeyBehavior="none"
      renderEmptyState={() => <span {...hooks.slot('status')}>{strings.noResults}</span>}
      items={items}
      selectionMode="single"
      selectedKeys={panel.activeKey === null ? [] : [toCollectionKey(panel.activeKey)]}
      disabledKeys={panel.options
        .filter((option) => option.isDisabled)
        .map((option) => toCollectionKey(option.id))}
      // Pressing the active option again empties the selection: it activates that option.
      onSelectionChange={(keys) => {
        const picked = keys === 'all' ? undefined : [...keys][0];
        const key = picked === undefined ? panel.activeKey : fromCollectionKey(picked);
        const option = panel.options.find((candidate) => candidate.id === key);
        if (option) onActivate(panel.level, option);
      }}
    >
      {(item) => <CascaderOptionRow id={item.id} option={item.option} />}
    </ListBox>
  );
  if (!isVirtualized) return list;
  return <ListVirtualizer layoutOptions={pickerListLayout}>{list}</ListVirtualizer>;
}

/** The words for a level whose options are not there yet. */
function useCascaderStatus() {
  const strings = useText(commonStrings, contentStrings, pickerStrings);
  return (status: 'loading' | 'failed') =>
    status === 'loading' ? strings.loading : strings.cascaderLoadFailed;
}

/**
 * Reads out the status of the level that waits for its options. It stays with the panels: a live
 * region that came with the level would be skipped.
 */
function CascaderAnnouncement({ panels }: Pick<CascaderPanelsProps, 'panels'>) {
  const describe = useCascaderStatus();
  const waiting = panels.findLast((panel) => panel.status !== 'ready');
  return (
    <VisuallyHidden role="status">
      {waiting && waiting.status !== 'ready' ? describe(waiting.status) : null}
    </VisuallyHidden>
  );
}

/** What a level shows while its options load, or once they failed, with a retry. */
function CascaderStatus({ panel, onRetry }: { panel: CascaderPanelModel; onRetry: () => void }) {
  const strings = useText(commonStrings);
  const describe = useCascaderStatus();
  return (
    <div {...hooks.slot('status', { status: panel.status })}>
      {panel.status === 'ready' ? null : describe(panel.status)}
      {panel.status === 'failed' ? (
        <Button size="sm" className={hooks.slotClass('retry')} onPress={onRetry}>
          {strings.retry}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * One level: its listbox, or its status. A long level draws only the options in view, so a request
 * for one of the others mounts the listbox afresh, which then scrolls to its active option and
 * focuses it. Another branch's options are another list, long or short by its own count.
 */
function CascaderPanel({
  panel,
  request,
  onActivate,
  onRetry,
}: {
  panel: CascaderPanelModel;
  /** The focus request for this level. */
  request: CascaderFocusRequest | null;
  onActivate: (level: number, option: CascaderOption) => void;
  onRetry: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // The request the listbox mounted with, which it answers itself.
  const [mounted, setMounted] = useState({ request, count: 0 });
  useEffect(() => {
    if (!request || request === mounted.request || !hasOption(panel, request.key)) return;
    if (!panelRef.current || findOption(panelRef.current, request.key)) return;
    // Which options are drawn is known only once the list has rendered.
    setMounted({ request, count: mounted.count + 1 });
  }, [panel, request, mounted]);
  return (
    <div ref={panelRef} {...hooks.slot('panel', { level: panel.level, status: panel.status })}>
      {panel.status === 'ready' ? (
        <CascaderListBox
          key={`${panel.branch} ${String(mounted.count)}`}
          panel={panel}
          isFocusRequested={request !== null}
          onActivate={onActivate}
        />
      ) : (
        <CascaderStatus panel={panel} onRetry={onRetry} />
      )}
    </div>
  );
}

/** The option a key event came from, and the level it is on. */
function readTarget(event: KeyboardEvent, panels: readonly CascaderPanelModel[]) {
  const element = isElement(event.target)
    ? event.target.closest('[role="option"][data-key]')
    : null;
  const level = Number(element?.closest('[data-level]')?.getAttribute('data-level'));
  const key = element ? fromCollectionKey(element.getAttribute('data-key') ?? '') : null;
  const option = panels[level]?.options.find((candidate) => candidate.id === key);
  return option ? { level, option } : null;
}

/**
 * Moves focus to the requested option of a level already drawn. A level drawn afresh, as it opens
 * or its options load, focuses its active or first enabled option itself when it mounts.
 */
function useRequestedFocus({
  panels: models,
  focus,
  onFocused,
}: Pick<CascaderPanelsProps, 'panels' | 'focus' | 'onFocused'>) {
  const panelsRef = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line @nkzw/require-use-effect-arguments -- the requested option may render a commit later, so every commit retries until it is focused.
  useEffect(() => {
    if (!focus) return;
    const panel = panelsRef.current?.querySelector(`[data-level="${String(focus.level)}"]`);
    // An option the level has but does not draw is on its way (`CascaderPanel`).
    const fallback = hasOption(models[focus.level], focus.key)
      ? undefined
      : panel?.querySelector<HTMLElement>('[role="option"]:not([aria-disabled="true"])');
    const target = (panel && findOption(panel, focus.key)) ?? fallback;
    if (target) {
      target.focus();
      onFocused();
      return;
    }
    // A level still loading keeps the request; focus waits on the branch that opens it.
    const panels = panelsRef.current;
    const waiting = panels?.querySelector<HTMLElement>(
      `[data-level="${String(focus.level - 1)}"] [role="option"][aria-selected="true"]`,
    );
    if (waiting && !containsFocus(panels)) waiting.focus();
  });
  return panelsRef;
}

/**
 * The open cascader's panels side by side, one listbox per level. Up and Down, Home, End and
 * typeahead move within a level; the logical forward arrow (Right, Left right to left) opens a
 * branch and moves into its level, the backward arrow returns to the option that opened the level,
 * and Enter, Space or a press opens a branch or chooses a leaf.
 */
export function CascaderPanels(props: CascaderPanelsProps) {
  const { panels, onActivate, onBack, onRetry } = props;
  const { direction } = useLocale();
  const panelsRef = useRequestedFocus(props);
  const { forward, backward } = readInlineKeys(direction === 'rtl');
  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.key !== forward && event.key !== backward) || hasCommandModifier(event)) return;
    const target = readTarget(event, panels);
    if (!target) return;
    event.preventDefault();
    if (event.key === backward) onBack(target.level);
    else if (isCascaderBranch(target.option) && !target.option.isDisabled) {
      onActivate(target.level, target.option);
    }
  };
  return (
    <div
      ref={panelsRef}
      {...hooks.slot('panels')}
      onKeyDown={onKeyDown}
      // An option of the requested level taking focus settles the request, so a later render never
      // pulls focus back. A listbox focuses itself first while it mounts empty, and keeps its
      // request until its items; a branch holding focus while its level loads keeps it too.
      onFocus={(event) => {
        const target = event.target;
        if (!isElement(target)) return;
        const level = Number(target.closest('[data-level]')?.getAttribute('data-level'));
        if (props.focus?.level === level && target.getAttribute('role') === 'option') {
          props.onFocused();
        }
      }}
    >
      {panels.map((panel) => (
        <CascaderPanel
          key={panel.level}
          panel={panel}
          request={props.focus?.level === panel.level ? props.focus : null}
          onActivate={onActivate}
          onRetry={() => onRetry(panel.level)}
        />
      ))}
      <CascaderAnnouncement panels={panels} />
    </div>
  );
}
