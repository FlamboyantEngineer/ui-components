'use client';

import { type CSSProperties, type MouseEvent, useId, useMemo, useRef, useState } from 'react';
import { measuredProperty } from '../../core/hooks.js';
import { useText } from '../../core/provider.js';
import { contentStrings, diagramStrings } from '../../core/strings/index.js';
import { Button } from '../../primitives/index.js';
import { containedWidth } from '../../utils/contained-width.js';
import { isElement } from '../../utils/is-element.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { Tooltip } from '../tooltip/tooltip.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import {
  getContextMenuRequestHandlers,
  useReleaseMissingSelection,
  useSequenceSelection,
} from './sequence-interaction.js';
import { layoutSequence, type SequenceLayout } from './sequence-layout.js';
import { SequenceStates, useStateFocusRecovery } from './sequence-states.js';
import type { StateMachineModelProps } from './state-machine-model.js';
import { hooks } from './state-machine-view-hooks.js';
import { useSequenceMeasurements } from './use-sequence-measurements.js';

export type StateMachineSequenceProps = Omit<
  StateMachineModelProps,
  | 'orientation'
  | 'isEditing'
  | 'onStatesChange'
  | 'onTransitionsChange'
  | 'onTransitionAdd'
  | 'defaultView'
>;

interface SequencePartsProps {
  props: StateMachineSequenceProps;
  layout: SequenceLayout;
}

/** A state button or transition label, whose own context menu requests never reach the background. */
const targetSelector = `.${hooks.slotClass('state')}, .${hooks.slotClass('transition-label')}`;

function getRouteFlags(route: SequenceLayout['routes'][number], props: StateMachineSequenceProps) {
  return {
    direction: route.direction,
    lane: route.lane,
    key: toKeyIdentity(route.transition.id),
    selected: route.transition.id === props.selectedTransitionKey,
    outgoing: route.transition.from === props.selectedKey,
  };
}

function StateMachineSequenceRoutes({ props, layout }: SequencePartsProps) {
  const routes = [...layout.routes].sort((a, b) => {
    const priority = (route: typeof a) =>
      Number(route.transition.id === props.selectedTransitionKey) * 2 +
      Number(route.transition.from === props.selectedKey);
    return priority(a) - priority(b);
  });
  return (
    <svg
      {...hooks.slot('routes')}
      aria-hidden="true"
      focusable="false"
      width={layout.width}
      height={layout.height}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}
    >
      {routes.map((route) => (
        <g
          key={toKeyIdentity(route.transition.id)}
          {...hooks.slot('route', getRouteFlags(route, props))}
        >
          <path {...hooks.slot('connector')} d={route.path} />
          <path {...hooks.slot('arrow')} d={route.arrow} />
        </g>
      ))}
    </svg>
  );
}

function StateMachineSequenceLabels({ props, layout }: SequencePartsProps) {
  const descriptionId = useId();
  // Label reading/focus order follows caller order, independently of lane packing and line stacking.
  const routes = new Map(layout.routes.map((route) => [route.transition.id, route]));
  return props.transitions.map((transition, index) => {
    const route = routes.get(transition.id);
    if (!route || !transition.label?.trim()) return null;
    const flags = getRouteFlags(route, props);
    const menu = getContextMenuRequestHandlers(
      props.onTransitionContextMenu &&
        ((event) => props.onTransitionContextMenu?.(transition.id, transition, event)),
    );
    const hint = props.getTransitionTooltip?.(transition);
    const isDescribed = Boolean(transition.description) || (hint !== null && hint !== undefined);
    const id = `${descriptionId}-${index}`;
    return (
      <span key={toKeyIdentity(transition.id)}>
        <Tooltip content={hint} isDisabled={hint === null || hint === undefined}>
          <Button
            {...hooks.slot('transition-label', flags)}
            aria-label={transition.label}
            aria-describedby={isDescribed ? id : undefined}
            aria-pressed={flags.selected}
            onPress={(event) => {
              if (transition.id !== props.selectedTransitionKey) {
                props.onTransitionSelectionChange?.(transition.id);
              }
              props.onTransitionAction?.(transition.id, transition, event);
            }}
            onKeyDown={(event) => {
              menu.onKeyDown?.(event);
              event.continuePropagation();
            }}
            onContextMenu={menu.onContextMenu}
            style={{
              position: 'absolute',
              left: route.labelX,
              top: route.labelY,
              width: 'max-content',
              zIndex: 2,
            }}
          >
            {props.renderTransitionLabel?.(transition) ?? transition.label}
          </Button>
        </Tooltip>
        {isDescribed ? (
          // The hint is read here too, always, so its own description never repeats it.
          <VisuallyHidden as="span" id={id}>
            {transition.description} {hint}
          </VisuallyHidden>
        ) : null}
      </span>
    );
  });
}

/** The focusable note shown while there are no states, the keyboard's way to the background menu. */
function StateMachineSequenceEmpty({ props }: { props: StateMachineSequenceProps }) {
  const strings = useText(contentStrings, diagramStrings);
  const contentId = useId();
  const menu = getContextMenuRequestHandlers(props.onBackgroundContextMenu);
  const content = props.emptyState;
  return (
    <div
      {...hooks.slot('empty')}
      role="note"
      tabIndex={0}
      aria-label={props.emptyLabel ?? strings.stateMachineEmpty}
      aria-describedby={content === null || content === undefined ? undefined : contentId}
      onKeyDown={menu.onKeyDown}
    >
      {content === null || content === undefined ? null : (
        <div {...hooks.slot('empty-content')} id={contentId}>
          {content}
        </div>
      )}
    </div>
  );
}

/** The background's context menu request; a state or label request belongs to its target alone. */
function toBackgroundContextMenu(
  dispatch: StateMachineSequenceProps['onBackgroundContextMenu'],
): (event: MouseEvent<HTMLDivElement>) => void {
  const background = getContextMenuRequestHandlers(dispatch);
  return (event) => {
    if (isElement(event.target) && event.target.closest(targetSelector)) return;
    background.onContextMenu?.(event);
  };
}

const viewportStyle: CSSProperties = { position: 'relative', maxWidth: '100%' };
const drawnViewportStyle: CSSProperties = { ...viewportStyle, ...containedWidth };

/** Whether every state and transition the host selected is still shown, and so selectable. */
function useSelectionReconciliation(props: StateMachineSequenceProps, layout: SequenceLayout) {
  const selectedState = props.states.find((state) => state.id === props.selectedKey);
  useReleaseMissingSelection(
    props.selectedKey,
    Boolean(selectedState && !selectedState.isDisabled),
    props.onSelectionChange,
  );
  const selectedRoute = layout.routes.find(
    (route) => route.transition.id === props.selectedTransitionKey,
  );
  useReleaseMissingSelection(
    props.selectedTransitionKey,
    Boolean(selectedRoute?.transition.label?.trim()),
    props.onTransitionSelectionChange,
  );
}

export function StateMachineSequence({
  ref,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  'aria-details': ariaDetails,
  ...hostProps
}: StateMachineSequenceProps) {
  const props = useSequenceSelection(hostProps);
  const strings = useText(contentStrings, diagramStrings);
  const rootRef = useRef<HTMLDivElement>(null);
  const rootRefs = useMemo(() => mergeRefs(rootRef, ref), [ref]);
  const focus = useStateFocusRecovery(rootRef, props.states);
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const measurements = useSequenceMeasurements(viewport, props);
  const layout = layoutSequence({
    states: props.states,
    transitions: props.transitions,
    density: props.density,
    size: props.size,
    geometry: props.sequenceGeometry,
    measurements,
  });
  useSelectionReconciliation(props, layout);
  const onBackgroundContextMenu = toBackgroundContextMenu(props.onBackgroundContextMenu);
  const isEmpty = props.states.length === 0;
  return (
    <div
      {...hooks.root({
        className: props.className,
        props,
        data: {
          presentation: 'sequence',
          size: props.size ?? 'md',
          density: props.density ?? 'default',
          orientation: 'horizontal',
          empty: isEmpty,
        },
      })}
      id={props.id}
      ref={rootRefs}
      role="group"
      aria-labelledby={ariaLabelledby}
      aria-label={ariaLabel ?? (ariaLabelledby ? undefined : strings.stateMachine)}
      aria-describedby={ariaDescribedby}
      aria-details={ariaDetails}
      style={{ minWidth: 0, maxWidth: '100%' }}
    >
      <div
        {...hooks.slot('viewport')}
        ref={setViewport}
        onContextMenu={onBackgroundContextMenu}
        style={isEmpty ? viewportStyle : drawnViewportStyle}
      >
        {isEmpty ? (
          <StateMachineSequenceEmpty props={props} />
        ) : (
          <div
            {...hooks.slot('content')}
            style={{
              position: 'relative',
              width: layout.width,
              height: layout.height,
              ...measuredProperty('sequence-lane-pitch', layout.lanePitch),
              ...measuredProperty('sequence-state-gap', layout.stateGap),
              ...measuredProperty('sequence-row-spacer', layout.rowSpacer),
            }}
          >
            <StateMachineSequenceRoutes props={props} layout={layout} />
            <SequenceStates props={props} layout={layout} rootRef={rootRef} focus={focus} />
            <StateMachineSequenceLabels props={props} layout={layout} />
          </div>
        )}
      </div>
    </div>
  );
}
