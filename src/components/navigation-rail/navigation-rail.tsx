'use client';

import { type ReactNode, type RefObject, useId, useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { ChevronDoubleLeftGlyph, ChevronDoubleRightGlyph } from '../../core/glyphs.js';
import { measuredProperty } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useStorage, useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { FocusScope, useFocusManager, useLocale } from '../../primitives/index.js';
import { columnFocusMoves } from '../../utils/arrow-keys.js';
import { clamp } from '../../utils/clamp.js';
import { isEditableTarget } from '../../utils/is-editable-target.js';
import { isFromWithin, isHTMLElement } from '../../utils/is-element.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { booleanCodec, numberCodec } from '../../utils/json-codec.js';
import { readFiniteProp } from '../../utils/number-props.js';
import {
  closestHiddenSubtree,
  isHiddenOrGone,
  useFocusRecovery,
} from '../../utils/use-focus-recovery.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { Button } from '../button/button.js';
import { ResizeHandle } from '../split-view/split-view.js';
import { NavigationRailContext, navigationRailHooks as hooks } from './navigation-rail-state.js';

export interface NavigationRailProps extends RefProps<HTMLElement>, BaseProps, AriaLabellingProps {
  /** The `NavigationRailSection`s. */
  children?: ReactNode;
  /** Content above the sections, such as a product link; the collapse button follows it. */
  header?: ReactNode;
  /** Content below the sections, such as the signed-in person. */
  footer?: ReactNode;
  /** Whether the rail shows icons only (controlled). */
  isCollapsed?: boolean | undefined;
  /** Whether the rail starts collapsed when uncontrolled. Defaults to false. */
  defaultCollapsed?: boolean | undefined;
  /** Called when the rail collapses or expands. */
  onCollapsedChange?: ((isCollapsed: boolean) => void) | undefined;
  /** Draws a handle at the inline end that resizes the expanded rail. */
  isResizable?: boolean | undefined;
  /** The expanded width in pixels (controlled). */
  width?: number | undefined;
  /** The expanded width in pixels when uncontrolled. Defaults to 240. */
  defaultWidth?: number | undefined;
  /** Called with the new width when a drag ends or after a key step. */
  onWidthChange?: ((width: number) => void) | undefined;
  /** The smallest width a resize reaches. Defaults to 180. */
  minWidth?: number | undefined;
  /** The largest width a resize reaches. Defaults to 400. */
  maxWidth?: number | undefined;
  /** Keeps the uncontrolled collapsed state and width in the provider storage under this key. */
  persistKey?: string | undefined;
}

const linkSelector = `.${hooks.slotClass('link')}, .${hooks.slotClass('group-trigger')}`;

interface RailBodyProps {
  id: string;
  children: ReactNode;
}

/** The scrolling list of sections. Up and Down, Home and End move focus between its entries. */
function RailBody({ id, children }: RailBodyProps) {
  const focusManager = useFocusManager();
  return (
    <div
      {...hooks.slot('body')}
      id={id}
      onKeyDown={(event) => {
        const move = columnFocusMoves.get(event.key);
        if (!move || !focusManager || event.shiftKey || !isFreeEditKey(event.nativeEvent)) return;
        // A field a host places in a section keeps its caret keys, and an overlay opened from the
        // rail, whose keys React bubbles here, keeps all of its own.
        if (isEditableTarget(event.target)) return;
        if (!isFromWithin(event)) return;
        event.preventDefault();
        focusManager[move]({ accept: (node) => node.matches(linkSelector) });
      }}
    >
      {children}
    </div>
  );
}

interface RailResizeProps {
  width: number;
  minWidth: number;
  maxWidth: number;
  onResize: (width: number | null) => void;
  onResizeEnd: (width: number) => void;
  /** Changes with the persist key, storage or bounds; a drag begun for another owner is dropped. */
  owner: object;
}

/** The handle that resizes the expanded rail: live while dragging, committed when the drag ends. */
function RailResizeHandle({
  width,
  minWidth,
  maxWidth,
  onResize,
  onResizeEnd,
  owner,
}: RailResizeProps) {
  const strings = useText(commonStrings);
  return (
    <ResizeHandle
      {...hooks.slot('resize-handle')}
      aria-label={strings.resizeNavigation}
      orientation="vertical"
      value={width}
      minValue={minWidth}
      maxValue={maxWidth}
      extent={maxWidth}
      resetKey={owner}
      onChange={onResize}
      onChangeCancel={() => onResize(null)}
      onChangeEnd={(next) => {
        onResize(null);
        onResizeEnd(next);
      }}
    />
  );
}

interface RailToggleProps {
  isCollapsed: boolean;
  bodyId: string;
  onPress: () => void;
}

/** The button that collapses the rail, pointing to the inline start, or expands it again. */
function RailToggle({ isCollapsed, bodyId, onPress }: RailToggleProps) {
  const strings = useText(commonStrings);
  const { direction } = useLocale();
  const label = strings.toggleNavigation(isCollapsed);
  const pointsLeft = isCollapsed === (direction === 'rtl');
  return (
    <Button
      {...hooks.slot('toggle')}
      icon={pointsLeft ? ChevronDoubleLeftGlyph : ChevronDoubleRightGlyph}
      label={label}
      tooltip={label}
      size="sm"
      aria-expanded={!isCollapsed}
      aria-controls={bodyId}
      onPress={onPress}
    />
  );
}

/**
 * Keeps focus in the rail when a group closes over the item holding it (also by the rail
 * collapsing, which closes every group): focus moves to the trigger of the closed group, the
 * outermost one shown when groups nest, else to the rail's collapse button.
 */
function useRailFocusRecovery(rootRef: RefObject<HTMLElement | null>) {
  useFocusRecovery(rootRef, (lost) => {
    let target: Element | null | undefined = lost;
    while (target && isHiddenOrGone(target)) {
      const group: Element | null | undefined = closestHiddenSubtree(target)?.closest(
        `.${hooks.slotClass('group')}`,
      );
      target = group?.querySelector(`.${hooks.slotClass('group-trigger')}`);
    }
    const toggle = rootRef.current?.querySelector(`.${hooks.slotClass('toggle')}`);
    return isHTMLElement(target) ? target : isHTMLElement(toggle) ? toggle : null;
  });
}

function readWidth(value: number | undefined, prop: string): number {
  return readFiniteProp(value, 240, `NavigationRail ${prop}`);
}

function readBounds(min: number | undefined, max: number | undefined) {
  return [
    readFiniteProp(min, 180, 'NavigationRail minWidth'),
    readFiniteProp(max, 400, 'NavigationRail maxWidth'),
  ] as const;
}

/**
 * The side navigation of an application (a `navigation` landmark): a header with a collapse
 * button, sections of links and groups, and a footer. Collapsed, it shows icons with tooltips; it
 * can be resized, and its collapsed state and width persist through the provider storage.
 */
export function NavigationRail({
  ref,
  children,
  header,
  footer,
  isCollapsed: collapsedProp,
  defaultCollapsed = false,
  onCollapsedChange,
  isResizable = false,
  width: widthProp,
  defaultWidth,
  onWidthChange,
  minWidth: minWidthProp,
  maxWidth: maxWidthProp,
  persistKey,
  className,
  ...rest
}: NavigationRailProps) {
  const bodyId = `${useId()}-body`;
  const [minWidth, maxWidth] = readBounds(minWidthProp, maxWidthProp);
  const [rootRef, rootRefs] = useForwardedRef(ref);
  useRailFocusRecovery(rootRef);
  const [isCollapsed, setCollapsed] = usePersistedValue({
    value: collapsedProp,
    defaultValue: defaultCollapsed,
    onChange: onCollapsedChange,
    persistKey: persistKey === undefined ? undefined : `${persistKey}:collapsed`,
    codec: booleanCodec,
  });
  const [committedWidth, setWidth] = usePersistedValue({
    value: widthProp === undefined ? undefined : readWidth(widthProp, 'width'),
    defaultValue: readWidth(defaultWidth, 'defaultWidth'),
    onChange: onWidthChange,
    persistKey: persistKey === undefined ? undefined : `${persistKey}:width`,
    codec: numberCodec,
  });
  // A drag or preview begun under another key, storage or bounds is dropped, never committed.
  const owner = useShallowStable({ persistKey, storage: useStorage(), minWidth, maxWidth });
  const [liveWidth, setLiveWidth] = useStateFor<number | null>(owner, null);
  // A stored or controlled width outside the bounds is drawn at the nearest bound.
  const width = clamp(liveWidth ?? committedWidth, minWidth, maxWidth);
  const state = useMemo(
    () => ({ isCollapsed, expand: () => setCollapsed(false) }),
    [isCollapsed, setCollapsed],
  );
  return (
    <nav
      ref={rootRefs}
      {...rest}
      {...hooks.root({
        className,
        data: { collapsed: isCollapsed, resizable: isResizable, resizing: liveWidth !== null },
      })}
      style={isResizable ? measuredProperty('navigation-rail-width', width) : undefined}
    >
      <NavigationRailContext value={state}>
        <div {...hooks.slot('header')}>
          <RailToggle
            isCollapsed={isCollapsed}
            bodyId={bodyId}
            onPress={() => setCollapsed(!isCollapsed)}
          />
          {header}
        </div>
        <FocusScope>
          <RailBody id={bodyId}>{children}</RailBody>
        </FocusScope>
        {isEmptyNode(footer) ? null : <div {...hooks.slot('footer')}>{footer}</div>}
        {isResizable && !isCollapsed ? (
          <RailResizeHandle
            width={width}
            minWidth={minWidth}
            maxWidth={maxWidth}
            onResize={setLiveWidth}
            onResizeEnd={setWidth}
            owner={owner}
          />
        ) : null}
      </NavigationRailContext>
    </nav>
  );
}
