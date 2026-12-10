'use client';

import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import {
  Disclosure as AriaDisclosure,
  DisclosureGroup as AriaDisclosureGroup,
  DisclosureGroupStateContext,
  FocusScope,
} from '../../primitives/index.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { materializeIterator } from '../../utils/materialize-iterator.js';
import type { ElementRender } from '../../utils/render-element.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { warnInDevelopment } from '../../utils/warn-in-development.js';
import { type HeadingLevel, useHeadingLevel } from '../section-header/section-header.js';
import {
  disclosureGroupHooks as groupHooks,
  disclosureHooks as hooks,
  type DisclosureIndicatorPosition,
  DisclosurePartsContext,
} from './disclosure-hooks.js';
import { DisclosurePanel, DisclosureTitle } from './disclosure-parts.js';

export type { DisclosureIndicatorPosition } from './disclosure-hooks.js';

/** The states a disclosure passes to `render` with its root's props. */
export interface DisclosureRenderState {
  isExpanded: boolean;
  /** Keyboard focus is inside the disclosure. */
  isFocusVisibleWithin: boolean;
  isDisabled: boolean;
}

/** The state a disclosure group passes to `render` with its root's props. */
export interface AccordionRenderState {
  isDisabled: boolean;
}

export interface DisclosureProps extends Omit<BaseProps, 'id'>, RefProps<HTMLDivElement> {
  /** The disclosure's key among a `Accordion`'s expanded keys; it stays off the element. */
  id?: Key | undefined;
  /** Whether the panel shows (controlled). */
  isExpanded?: boolean | undefined;
  /** Whether the panel shows at first when uncontrolled. */
  defaultExpanded?: boolean | undefined;
  /** Receives each requested expanded state, also while controlled. */
  onExpandedChange?: ((isExpanded: boolean) => void) | undefined;
  /** Disables the trigger; the panel keeps its state. */
  isDisabled?: boolean | undefined;
  /**
   * The title the disclosure draws in its trigger; `children` then fill its panel. Without it,
   * `children` compose the parts: a `DisclosureTitle` (or a `DisclosureHeader` around one) and a
   * `DisclosurePanel`.
   */
  title?: ReactNode;
  /** The title's heading level. Defaults to one below the enclosing section's, else 3. */
  headingLevel?: HeadingLevel | undefined;
  /** Where the trigger's indicator glyph sits. Defaults to `start`. */
  indicatorPosition?: DisclosureIndicatorPosition | undefined;
  /** The panel's content with `title`, else the parts. */
  children?: ReactNode;
  /** Replaces the root `<div>` with the caller's own, given its props and state. */
  render?: ElementRender<'div', DisclosureRenderState> | undefined;
}

export interface AccordionProps extends BaseProps, RefProps<HTMLDivElement> {
  /** The `id`s of the open disclosures (controlled). */
  expandedKeys?: Iterable<Key> | undefined;
  /** The `id`s of the disclosures open at first when uncontrolled. */
  defaultExpandedKeys?: Iterable<Key> | undefined;
  /** Receives the requested set of open `id`s after each toggle. */
  onExpandedChange?: ((keys: Set<Key>) => void) | undefined;
  /** Lets several disclosures stay open; by default opening one closes the other. */
  allowsMultipleExpanded?: boolean | undefined;
  /** Disables every disclosure in the group. */
  isDisabled?: boolean | undefined;
  /** The group's disclosures, each with an `id` naming it in the expanded keys. */
  children?: ReactNode;
  /** Replaces the root `<div>` with the caller's own, given its props and state. */
  render?: ElementRender<'div', AccordionRenderState> | undefined;
}

/**
 * React Aria replaces a falsy disclosure id with a generated one, so `0` and `''` would not match
 * the group's keys: ids and keys cross to it encoded.
 */
function toGroupKeys(
  keys: Iterable<Key> | undefined,
  allowsMultipleExpanded: boolean,
): Key[] | undefined {
  return limitExpandedKeys(keys, allowsMultipleExpanded)?.map(toCollectionKey);
}

/**
 * The expanded keys a disclosure group hands React Aria: all of them, or in one-at-a-time mode at
 * most the first. React Aria corrects more than one key in that mode on every render and reports
 * each correction, so a controlled group given two keys would report without end
 * (UIC-DISCLOSURE-3.2).
 */
export function limitExpandedKeys<K>(
  keys: Iterable<K> | undefined,
  allowsMultipleExpanded: boolean,
): K[] | undefined {
  if (keys === undefined) return undefined;
  const list = Array.from(materializeIterator(keys));
  return allowsMultipleExpanded ? list : list.slice(0, 1);
}

/** Whether a disclosure sits in an `Accordion`, whose keys name it by `id`. */
const AccordionContext = createContext(false);

/**
 * A collapsible section: a heading whose trigger toggles a panel. With
 * `title` it draws its own title and panel; without it, the caller composes the parts. Inside a
 * `Accordion` its `id` is its key among the group's expanded keys.
 */
export function Disclosure(props: DisclosureProps) {
  return <DisclosureRoot {...props} hasHeading />;
}

export type CollapsibleProps = Omit<
  DisclosureProps,
  'title' | 'headingLevel' | 'indicatorPosition'
>;

export interface AccordionItemProps extends Omit<DisclosureProps, 'title' | 'id'> {
  /** The item's key among the accordion's expanded keys. */
  id: Key;
}

/** A single show-and-hide region whose trigger need not be a heading. */
export function Collapsible(props: CollapsibleProps) {
  return <DisclosureRoot {...props} indicatorPosition="end" hasHeading={false} />;
}

/** A composed row in an accordion, with its indicator at the end by default. */
export function AccordionItem({ indicatorPosition = 'end', ...rest }: AccordionItemProps) {
  return <DisclosureRoot {...rest} indicatorPosition={indicatorPosition} hasHeading />;
}

function DisclosureRoot({
  hasHeading,
  id,
  title,
  headingLevel,
  indicatorPosition = 'start',
  children,
  className,
  ...rest
}: DisclosureProps & { hasHeading: boolean }) {
  const isInAccordion = useContext(AccordionContext);
  const group = useContext(DisclosureGroupStateContext);
  const isGrouped = isInAccordion && group !== null;
  useEffect(() => {
    if (isGrouped && id === undefined)
      warnInDevelopment(
        'A disclosure in an Accordion needs an `id`: without one the accordion reports a generated key the host cannot store or pass back.',
      );
  }, [isGrouped, id]);
  const level = useHeadingLevel(headingLevel);
  const parts = useMemo(
    () => ({ level, indicatorPosition, hasHeading }),
    [level, indicatorPosition, hasHeading],
  );
  return (
    <AriaDisclosure
      {...rest}
      id={id === undefined ? undefined : toCollectionKey(id)}
      {...hooks.root({ className, data: { indicatorPosition } })}
    >
      <DisclosurePartsContext value={parts}>
        {isEmptyNode(title) ? (
          children
        ) : (
          <>
            <DisclosureTitle>{title}</DisclosureTitle>
            <DisclosurePanel>{children}</DisclosurePanel>
          </>
        )}
      </DisclosurePartsContext>
    </AriaDisclosure>
  );
}

/**
 * Disclosures that expand together, one at a time as an accordion
 * unless `allowsMultipleExpanded`. Arrow keys, Home and End move focus between their triggers.
 */
export function Accordion({
  expandedKeys,
  defaultExpandedKeys,
  onExpandedChange,
  allowsMultipleExpanded = false,
  className,
  children,
  ...rest
}: AccordionProps) {
  const ariaExpandedKeys = useMemo(
    () => toGroupKeys(expandedKeys, allowsMultipleExpanded),
    [expandedKeys, allowsMultipleExpanded],
  );
  const ariaDefaultExpandedKeys = useMemo(
    () => toGroupKeys(defaultExpandedKeys, allowsMultipleExpanded),
    [defaultExpandedKeys, allowsMultipleExpanded],
  );
  return (
    <AriaDisclosureGroup
      {...rest}
      allowsMultipleExpanded={allowsMultipleExpanded}
      expandedKeys={ariaExpandedKeys}
      defaultExpandedKeys={ariaDefaultExpandedKeys}
      onExpandedChange={
        onExpandedChange &&
        ((keys: Set<Key>) => onExpandedChange(new Set(Array.from(keys, fromCollectionKey))))
      }
      {...groupHooks.root({ className })}
    >
      <AccordionContext value>
        <FocusScope>{children}</FocusScope>
      </AccordionContext>
    </AriaDisclosureGroup>
  );
}

export type {
  AccordionTriggerProps,
  CollapsibleTriggerProps,
  DisclosureHeaderProps,
  DisclosurePanelProps,
  DisclosurePanelRenderState,
  DisclosurePanelRole,
  DisclosureTitleProps,
} from './disclosure-parts.js';
export type {
  DisclosurePanelProps as AccordionContentProps,
  DisclosurePanelProps as CollapsibleContentProps,
} from './disclosure-parts.js';
export {
  AccordionTrigger,
  CollapsibleTrigger,
  DisclosureContentScope,
  DisclosureHeader,
  DisclosurePanel,
  DisclosureTitle,
} from './disclosure-parts.js';
export {
  DisclosurePanel as AccordionContent,
  DisclosurePanel as CollapsibleContent,
} from './disclosure-parts.js';
