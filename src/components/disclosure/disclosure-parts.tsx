'use client';

// The parts a disclosure is composed of: a header, the title that toggles it, and its panel.
import { type ReactNode, type Ref, type RefObject, useContext, useEffect, useRef } from 'react';
import type { AriaLabellingProps, PressEventProps } from '../../core/events.js';
import { ChevronDownGlyph, ChevronUpGlyph, type GlyphComponent } from '../../core/glyphs.js';
import { mergeClassNames } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { Glyph } from '../../core/provider.js';
import {
  Button as AriaButton,
  DisclosureGroupStateContext,
  DisclosurePanel as AriaDisclosurePanel,
  DisclosureStateContext,
  Heading,
  type KeyboardEvent,
  useFocusManager,
} from '../../primitives/index.js';
import { columnFocusMoves } from '../../utils/arrow-keys.js';
import { isElement } from '../../utils/is-element.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { listAnimations } from '../../utils/list-animations.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import type { ElementRender } from '../../utils/render-element.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useExpandGlyph } from '../expand-toggle/expand-toggle.js';
import { HeadingLevelContext } from '../section-header/section-header.js';
import {
  disclosureGroupHooks,
  disclosureHooks as hooks,
  type DisclosureIndicatorPosition,
  DisclosurePartsContext,
} from './disclosure-hooks.js';

export interface DisclosureHeaderProps extends RefProps<HTMLDivElement>, BaseProps {
  /** A `DisclosureTitle` and the controls beside it, which do not toggle the disclosure. */
  children?: ReactNode;
}

export interface CollapsibleTriggerProps
  extends
    BaseProps,
    RefProps<HTMLButtonElement>,
    AriaLabellingProps,
    Pick<PressEventProps, 'onPress'> {
  /** The button's visible label and any decorative indicator. */
  children?: ReactNode;
}

export type AccordionTriggerProps = CollapsibleTriggerProps;

export interface DisclosureTitleProps extends RefProps<HTMLHeadingElement>, BaseProps {
  /** The title, inside the trigger. */
  children?: ReactNode;
  /** The trigger button, such as to move focus to it. */
  triggerRef?: Ref<HTMLButtonElement> | undefined;
}

/** The panel's role: `group` (the default), or `region` for a landmark-worthy section. */
export type DisclosurePanelRole = 'group' | 'region';

/** The state a disclosure panel passes to `render` with its element's props. */
export interface DisclosurePanelRenderState {
  /** Keyboard focus is inside the panel. */
  isFocusVisibleWithin: boolean;
}

export interface DisclosurePanelProps extends RefProps<HTMLDivElement>, BaseProps {
  /** The panel's role. Defaults to `group`. */
  role?: DisclosurePanelRole | undefined;
  /** The content that the disclosure shows and hides. */
  children?: ReactNode;
  /** Replaces the panel's `<div>` with the caller's own, given its props and state. */
  render?: ElementRender<'div', DisclosurePanelRenderState> | undefined;
}

/** While collapsed a start indicator points to the inline end and an end one down; open, they turn. */
function useIndicatorGlyph(
  position: DisclosureIndicatorPosition,
  isExpanded: boolean,
): GlyphComponent {
  const startGlyph = useExpandGlyph(isExpanded);
  if (position === 'start') return startGlyph;
  return isExpanded ? ChevronUpGlyph : ChevronDownGlyph;
}

/**
 * Arrow keys, Home and End on a trigger move focus between the triggers of its own group, skipping
 * disabled ones and those of groups nested in a panel. Outside a group the keys do nothing. Other
 * keys keep propagating, which React Aria stops by default once a key handler is set.
 */
function useGroupNavigation() {
  const group = useContext(DisclosureGroupStateContext);
  const focusManager = useFocusManager();
  return (event: KeyboardEvent) => {
    const move = columnFocusMoves.get(event.key);
    if (!group || !focusManager || !move || !isFreeEditKey(event.nativeEvent)) {
      event.continuePropagation();
      return;
    }
    const target = event.target;
    const ownGroup = isElement(target)
      ? target.closest(`.${disclosureGroupHooks.className}`)
      : null;
    event.preventDefault();
    focusManager[move]({
      wrap: true,
      accept: (node) =>
        node.classList.contains(hooks.slotClass('trigger')) &&
        node.closest(`.${disclosureGroupHooks.className}`) === ownGroup,
    });
  };
}

/** The row that holds a `DisclosureTitle` and controls beside it, such as actions. */
export function DisclosureHeader({ className, children, ...rest }: DisclosureHeaderProps) {
  return (
    <div {...rest} className={mergeClassNames(hooks.slotClass('header'), className)}>
      {children}
    </div>
  );
}

/** A button that shows and hides the content without introducing a heading. */
export function CollapsibleTrigger(props: CollapsibleTriggerProps) {
  return <DisclosureTrigger {...props} hasIndicator={false} />;
}

/** An accordion's heading and its trigger, whose ref and attributes go to the button. */
export function AccordionTrigger(props: AccordionTriggerProps) {
  return (
    <DisclosureHeading>
      <DisclosureTrigger {...props} hasIndicator />
    </DisclosureHeading>
  );
}

function DisclosureHeading({ className, ...rest }: Omit<DisclosureTitleProps, 'triggerRef'>) {
  const { level } = useContext(DisclosurePartsContext);
  return (
    <Heading
      {...rest}
      level={level}
      className={mergeClassNames(hooks.slotClass('heading'), className)}
    />
  );
}

/** The disclosure's heading with optional access to its heading and trigger elements separately. */
export function DisclosureTitle({ children, triggerRef, ...rest }: DisclosureTitleProps) {
  return (
    <DisclosureHeading {...rest}>
      <DisclosureTrigger ref={triggerRef} hasIndicator>
        {children}
      </DisclosureTrigger>
    </DisclosureHeading>
  );
}

function DisclosureTrigger({
  className,
  children,
  hasIndicator,
  ...rest
}: CollapsibleTriggerProps & { hasIndicator: boolean }) {
  const { indicatorPosition } = useContext(DisclosurePartsContext);
  const isExpanded = useContext(DisclosureStateContext)?.isExpanded ?? false;
  const glyph = useIndicatorGlyph(indicatorPosition, isExpanded);
  const onKeyDown = useGroupNavigation();
  const indicator = hasIndicator ? (
    <Glyph icon={glyph} className={hooks.slotClass('indicator')} />
  ) : null;
  return (
    <AriaButton
      {...rest}
      {...hooks.slot(
        'trigger',
        { indicatorPosition: hasIndicator ? indicatorPosition : undefined },
        className,
      )}
      slot="trigger"
      onKeyDown={onKeyDown}
    >
      {indicatorPosition === 'start' ? indicator : null}
      <span {...hooks.slot('title')}>{children}</span>
      {indicatorPosition === 'end' ? indicator : null}
    </AriaButton>
  );
}

/**
 * Scopes a disclosure panel's content out of its disclosure: a disclosure inside keeps its own
 * state instead of joining the enclosing group, and an expand toggle inside owns its state instead
 * of showing and toggling the enclosing disclosure.
 */
function DisclosureContentScope({ children }: { children: ReactNode }) {
  return (
    <DisclosureGroupStateContext value={null}>
      <DisclosureStateContext value={null}>{children}</DisclosureStateContext>
    </DisclosureGroupStateContext>
  );
}

/**
 * Puts the panel in the state its slide ends in once none runs. React Aria drops that last step when
 * the slide is cancelled, as when a view around it is hidden meanwhile, so an opened panel would keep
 * a fixed height and cut later content off, and a closed one would keep its controls in the tab
 * order. A slide another press replaced is cancelled too, but the new one still runs then. The frame
 * after each change covers what sends no event here: a slide cancelled while an `Activity` had this
 * effect cleaned up, and the end of a closing that came after the panel had opened again.
 */
function useSettledSlide(panelRef: RefObject<HTMLElement | null>, isExpanded: boolean) {
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;
    const settle = () => {
      if (listAnimations(panel).length > 0) return;
      if (isExpanded) {
        panel.removeAttribute('hidden');
        for (const size of ['--disclosure-panel-width', '--disclosure-panel-height'])
          // React Aria's measured properties, given the value it ends the slide with.
          panel.style.setProperty(size, 'auto');
      } else {
        panel.setAttribute('hidden', 'until-found');
      }
    };
    const settleOwn = (event: Event) => {
      if (event.target === panel) settle();
    };
    const view = getOwnerWindow(panel);
    const frame = view.requestAnimationFrame(settle);
    panel.addEventListener('transitioncancel', settleOwn);
    panel.addEventListener('animationcancel', settleOwn);
    return () => {
      view.cancelAnimationFrame(frame);
      panel.removeEventListener('transitioncancel', settleOwn);
      panel.removeEventListener('animationcancel', settleOwn);
    };
  }, [panelRef, isExpanded]);
}

/**
 * A disclosure panel without hooks of its own, for the components whose panel carries theirs: it
 * settles a cancelled slide, and what is inside belongs to its content (`DisclosureContentScope`).
 */
export function PlainDisclosurePanel({ ref, children, ...rest }: DisclosurePanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useSettledSlide(panelRef, useContext(DisclosureStateContext)?.isExpanded ?? false);
  const panelRefs = useMergedRefs(panelRef, ref);
  return (
    <AriaDisclosurePanel {...rest} ref={panelRefs}>
      <DisclosureContentScope>{children}</DisclosureContentScope>
    </AriaDisclosurePanel>
  );
}

/**
 * The content a disclosure shows and hides. It stays mounted while collapsed, headings inside take
 * the levels below the disclosure's title, and the disclosures and expand toggles inside are its
 * content's own.
 */
export function DisclosurePanel({ className, children, ...rest }: DisclosurePanelProps) {
  const { level, hasHeading } = useContext(DisclosurePartsContext);
  const parentLevel = useContext(HeadingLevelContext);
  return (
    <PlainDisclosurePanel {...rest} {...hooks.slot('panel', undefined, className)}>
      <HeadingLevelContext value={hasHeading ? level : parentLevel}>{children}</HeadingLevelContext>
    </PlainDisclosurePanel>
  );
}
