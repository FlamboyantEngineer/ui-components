'use client';

import { type JSX, type KeyboardEvent, useCallback, useId, useRef } from 'react';
import {
  ChevronDoubleLeftGlyph,
  ChevronDoubleRightGlyph,
  ChevronDownGlyph,
  ChevronUpGlyph,
  type GlyphComponent,
} from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Button as AriaButton, Toolbar, useLocale } from '../../primitives/index.js';
import { readInlineKeys } from '../../utils/arrow-keys.js';
import { normalizeCount } from '../../utils/count.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useWheelScrolling } from '../../utils/use-scroll-strip-overflow.js';
import { Badge } from '../badge/badge.js';
import { Button } from '../button/button.js';
import { Icon, toIconProps } from '../icon/icon.js';
import { DockPanelFades } from './dock-panel-fades.js';
import { dockPanelHooks as hooks } from './dock-panel-hooks.js';
import type { DockPanelPaneProps } from './dock-panel-pane.js';
import type { DockPanelFocus } from './use-dock-panel-focus.js';

/** The frame edge a panel sits against; `start` and `end` follow the reading direction. */
export type DockPanelPosition = 'start' | 'end' | 'bottom';

/** What a pane's tab and launcher show. */
export type DockPanelLauncherPane = Pick<
  DockPanelPaneProps,
  'id' | 'label' | 'icon' | 'count' | 'countVariant' | 'launcherCountVariant' | 'isDisabled'
>;

/** What the launchers and the toggle drive: the selected pane and whether it shows. */
export interface DockPanelOpenState {
  selectedKey: Key | null;
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
  openPane: (key: Key) => void;
}

interface DockPanelLaunchersProps {
  /** The panel's label, which names the toolbar. */
  label: string;
  position: DockPanelPosition;
  panes: readonly DockPanelLauncherPane[];
  state: DockPanelOpenState;
  focus: Pick<DockPanelFocus, 'setLauncherElement'>;
  /** The panes open in a drawer, so a launcher opens a dialog rather than the body. */
  isOverlay: boolean;
  /** The id of the element that holds the docked panes. */
  bodyId: string;
  /** Called with the pane whose launcher was activated. */
  onLaunch: (key: Key) => void;
  /** Draws a fade over each edge that hides launchers. */
  showEdgeFades: boolean;
}

interface DockPanelLauncherProps {
  pane: DockPanelLauncherPane;
  isSelected: boolean;
  isOpen: boolean;
  isOverlay: boolean;
  bodyId: string;
  setLauncherElement: DockPanelFocus['setLauncherElement'];
  onPress: () => void;
}

interface DockPanelToggleProps {
  label: string;
  position: DockPanelPosition;
  state: DockPanelOpenState;
  isOverlay: boolean;
  bodyId: string;
}

/** Counts above this show as `9+`; the launcher's description keeps the full count. */
export const dockPanelCountMax = 9;

/** The toggle points the way the panel moves: toward its edge to collapse, away to expand. */
function resolveToggleGlyph(
  position: DockPanelPosition,
  isExpanded: boolean,
  isRtl: boolean,
): GlyphComponent {
  if (position === 'bottom') return isExpanded ? ChevronDownGlyph : ChevronUpGlyph;
  const towardEnd = (position === 'end') === isExpanded;
  return towardEnd !== isRtl ? ChevronDoubleRightGlyph : ChevronDoubleLeftGlyph;
}

/** Home and End move focus to the first and last enabled launcher; the toolbar has the arrows. */
function moveToBound(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Home' && event.key !== 'End') return;
  const launchers = [
    ...event.currentTarget.querySelectorAll<HTMLElement>(
      `.${hooks.slotClass('launcher')}:not([disabled])`,
    ),
  ];
  const target = event.key === 'Home' ? launchers[0] : launchers.at(-1);
  if (!target) return;
  event.preventDefault();
  target.focus();
}

/** The arrow that moves toward the first launcher along the strip, mirrored right to left. */
function previousKey(orientation: 'horizontal' | 'vertical', isRtl: boolean): string {
  if (orientation === 'vertical') return 'ArrowUp';
  return readInlineKeys(isRtl).backward;
}

/**
 * Stops the toolbar's arrow before the first launcher: React Aria's toolbar walks every focusable
 * element, and the scroller, focusable from script (see `renderScroller`), is one, so it would take
 * focus and draw no ring. The arrow stops there, as the opposite one does after the last.
 */
function stopBeforeFirst(event: KeyboardEvent<HTMLElement>, key: string) {
  if (event.key !== key || event.altKey || event.ctrlKey || event.metaKey) return;
  const first = event.currentTarget.querySelector(
    `.${hooks.slotClass('launcher')}:not([disabled])`,
  );
  if (first === null || first !== event.target) return;
  event.preventDefault();
  event.stopPropagation();
}

/**
 * The launcher list scrolls, and Firefox would make a scroller a tab stop of its own; the arrow
 * keys and the launchers already reach everything in it.
 */
function renderScroller(props: JSX.IntrinsicElements['div']) {
  return <div {...props} tabIndex={-1} />;
}

/** One collapsed launcher: the pane's icon, its label (vertical beside a side edge) and count. */
function DockPanelLauncher({
  pane,
  isSelected,
  isOpen,
  isOverlay,
  bodyId,
  setLauncherElement,
  onPress,
}: DockPanelLauncherProps) {
  const strings = useText(commonStrings);
  const countId = useId();
  const count = normalizeCount(pane.count) || undefined;
  const { id } = pane;
  const ref = useCallback(
    (node: HTMLButtonElement | null) => setLauncherElement(id, node),
    [id, setLauncherElement],
  );
  return (
    <AriaButton
      {...hooks.slot('launcher', { selected: isSelected })}
      ref={ref}
      isDisabled={pane.isDisabled}
      aria-expanded={isOpen}
      aria-controls={isOverlay ? undefined : bodyId}
      aria-haspopup={isOverlay ? 'dialog' : undefined}
      aria-describedby={count === undefined ? undefined : countId}
      onPress={onPress}
    >
      <Icon {...toIconProps(pane.icon)} className={hooks.slotClass('launcher-icon')} />
      <span {...hooks.slot('launcher-label')}>{pane.label}</span>
      {count === undefined ? null : (
        <>
          <Badge
            className={hooks.slotClass('count')}
            variant={pane.launcherCountVariant ?? 'solid'}
            count={count}
            max={dockPanelCountMax}
            size="sm"
            aria-hidden
          />
          <span id={countId} hidden>
            {strings.itemCount(count)}
          </span>
        </>
      )}
    </AriaButton>
  );
}

/**
 * The collapsed panel's launchers as one toolbar: the arrow keys, Home and End move focus between
 * them, and a press, Enter or Space activates one. The list scrolls natively when it is longer
 * than the rail, with a fade at each edge that hides launchers when asked.
 */
export function DockPanelLaunchers({
  label,
  position,
  panes,
  state,
  focus,
  isOverlay,
  bodyId,
  onLaunch,
  showEdgeFades,
}: DockPanelLaunchersProps) {
  const strings = useText(commonStrings);
  const orientation = position === 'bottom' ? 'horizontal' : 'vertical';
  const backKey = previousKey(orientation, useLocale().direction === 'rtl');
  const listRef = useRef<HTMLDivElement>(null);
  useWheelScrolling(listRef, orientation === 'horizontal');
  return (
    // The toolbar forwards no key handlers, so its wrapper hears Home and End as they bubble.
    <div
      {...hooks.slot('strip', { orientation })}
      onKeyDownCapture={(event) => stopBeforeFirst(event, backKey)}
      onKeyDown={moveToBound}
    >
      <Toolbar
        aria-label={strings.panelPanes(label)}
        orientation={orientation}
        {...hooks.slot('launchers', { orientation })}
        ref={listRef}
        render={renderScroller}
      >
        {panes.map((pane) => (
          <DockPanelLauncher
            key={toKeyIdentity(pane.id)}
            pane={pane}
            isSelected={pane.id === state.selectedKey}
            isOpen={isOverlay && state.isOpen && pane.id === state.selectedKey}
            isOverlay={isOverlay}
            bodyId={bodyId}
            setLauncherElement={focus.setLauncherElement}
            onPress={() => onLaunch(pane.id)}
          />
        ))}
      </Toolbar>
      {showEdgeFades ? <DockPanelFades listRef={listRef} orientation={orientation} /> : null}
    </div>
  );
}

/** The button that collapses the panel and expands it again, pinned outside the scrolling list. */
export function DockPanelToggle({
  label,
  position,
  state,
  isOverlay,
  bodyId,
}: DockPanelToggleProps) {
  const strings = useText(commonStrings);
  const isRtl = useLocale().direction === 'rtl';
  const { isOpen } = state;
  const toggleLabel = isOpen ? strings.collapsePanel(label) : strings.expandPanel(label);
  return (
    <Button
      className={hooks.slotClass('toggle')}
      icon={resolveToggleGlyph(position, isOpen, isRtl)}
      label={toggleLabel}
      tooltip={toggleLabel}
      size="sm"
      isDisabled={state.selectedKey === null}
      aria-expanded={isOpen}
      aria-controls={isOverlay ? undefined : bodyId}
      onPress={() => state.setOpen(!isOpen)}
    />
  );
}
