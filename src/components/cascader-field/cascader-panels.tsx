'use client';

import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRightGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { commonStrings, contentStrings, pickerStrings } from '../../core/strings/index.js';
import {
  ListBox,
  ListBoxItem,
  ListLayout,
  Text,
  useLocale,
  Virtualizer,
} from '../../primitives/index.js';
import { containsFocus } from '../../utils/composed-focus.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { isElement } from '../../utils/is-element.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useHighlightKeptInView } from '../../utils/use-highlight-kept-in-view.js';
import { Button } from '../button/button.js';
import { pickerListLayout, usePickerVirtualized } from '../field/field.js';
import { Icon, toIconProps } from '../icon/icon.js';
import { Shortcut } from '../shortcut/shortcut.js';
import { cascaderFieldHooks as hooks } from './cascader-field-hooks.js';
import { type CascaderOption, isCascaderBranch } from './cascader-options.js';

/** One level of the open cascader: the options under the active option of the level before. */
export interface CascaderPanelModel {
  /** 0 for the top-level options. */
  level: number;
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
      {option.icon ? (
        <Icon {...toIconProps(option.icon)} className={hooks.slotClass('option-icon')} />
      ) : null}
      <span {...hooks.slot('option-label')}>{option.label}</span>
      {isEmptyNode(option.description) ? null : (
        <>
          {/* The space keeps the label and the description apart in the option's name. */}{' '}
          <span {...hooks.slot('option-description')}>{option.description}</span>
        </>
      )}
      {option.shortcut === undefined ? null : (
        <>
          {' '}
          <Shortcut chord={option.shortcut} className={hooks.slotClass('option-shortcut')} />
        </>
      )}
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
  const ref = useHighlightKeptInView(isVirtualized);
  const items = useMemo(
    () => panel.options.map((option) => ({ id: toCollectionKey(option.id), option })),
    [panel.options],
  );
  const list = (
    <ListBox
      ref={ref}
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
  return (
    <Virtualizer layout={ListLayout} layoutOptions={pickerListLayout}>
      {list}
    </Virtualizer>
  );
}

/** The loading or failure status of a level whose options are not there yet. */
function CascaderStatus({ panel, onRetry }: { panel: CascaderPanelModel; onRetry: () => void }) {
  const strings = useText(commonStrings, contentStrings, pickerStrings);
  return (
    <div {...hooks.slot('status', { status: panel.status })} role="status">
      {panel.status === 'loading' ? strings.loading : strings.cascaderLoadFailed}
      {panel.status === 'failed' ? (
        <Button size="sm" className={hooks.slotClass('retry')} onPress={onRetry}>
          {strings.retry}
        </Button>
      ) : null}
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
function useRequestedFocus(focus: CascaderFocusRequest | null, onFocused: () => void) {
  const panelsRef = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line @nkzw/require-use-effect-arguments -- the requested option may render a commit later, so every commit retries until it is focused.
  useEffect(() => {
    if (!focus) return;
    const panel = panelsRef.current?.querySelector(`[data-level="${String(focus.level)}"]`);
    const options = [...(panel?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const wanted = focus.key === null ? null : toCollectionKey(focus.key);
    const target =
      options.find((option) => option.dataset.key === wanted) ??
      options.find((option) => option.getAttribute('aria-disabled') !== 'true');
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
  const panelsRef = useRequestedFocus(props.focus, props.onFocused);
  const forward = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  const backward = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== forward && event.key !== backward) return;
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
        <div
          key={panel.level}
          {...hooks.slot('panel', { level: panel.level, status: panel.status })}
        >
          {panel.status === 'ready' ? (
            <CascaderListBox
              panel={panel}
              isFocusRequested={props.focus?.level === panel.level}
              onActivate={onActivate}
            />
          ) : (
            <CascaderStatus panel={panel} onRetry={() => onRetry(panel.level)} />
          )}
        </div>
      ))}
    </div>
  );
}
