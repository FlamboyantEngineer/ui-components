'use client';

import { type ReactNode, useRef } from 'react';
import { useText } from '../../core/provider.js';
import { chatModelPickerStrings } from '../../core/strings/index.js';
import {
  SliderFill,
  SliderStateContext,
  SliderThumb,
  SliderTrack,
  SliderTrackContext,
  useNumberFormatter,
  useSlider,
  useSliderState,
} from '../../primitives/index.js';
import { chatModelPickerHooks as hooks } from './chat-model-menu.js';
import type { ChatModelChoice } from './use-chat-model-choice.js';

interface ChatEffortSliderProps {
  choice: ChatModelChoice;
  info: ReactNode;
  isDisabled: boolean;
}

interface NamedSliderProps {
  label: string;
  /** The name of each step, read aloud in place of its number. */
  stepNames: readonly string[];
  value: number;
  isDisabled: boolean;
  onChange: (value: number) => void;
  children: ReactNode;
}

/**
 * React Aria's slider over steps 0 to n - 1, whose thumb reads each step's name as its value text.
 * The track and thumb inside are React Aria's own parts, reading this state.
 */
function NamedSlider({
  label,
  stepNames,
  value,
  isDisabled,
  onChange,
  children,
}: NamedSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const numberFormatter = useNumberFormatter();
  const props = {
    'aria-label': label,
    minValue: 0,
    maxValue: Math.max(stepNames.length - 1, 1),
    step: 1,
    value,
    isDisabled,
    onChange,
  };
  const state = useSliderState({ ...props, numberFormatter });
  const named = {
    ...state,
    getThumbValueLabel: (index: number) =>
      stepNames[state.getThumbValue(index)] ?? state.getThumbValueLabel(index),
  };
  const { groupProps, trackProps } = useSlider(props, named, trackRef);
  return (
    <SliderStateContext value={named}>
      <SliderTrackContext value={{ ...trackProps, ref: trackRef }}>
        <div {...groupProps} {...hooks.slot('slider', { disabled: isDisabled })}>
          {children}
        </div>
      </SliderTrackContext>
    </SliderStateContext>
  );
}

/**
 * The efforts the current model takes as a slider, one step each in their order, with the current
 * effort's name above the track and a mark per step. Moving the thumb chooses the effort there.
 */
export function ChatEffortSlider({ choice, info, isDisabled }: ChatEffortSliderProps) {
  const strings = useText(chatModelPickerStrings);
  const { efforts, effort } = choice;
  if (!effort) return null;
  const last = efforts.length - 1;
  const index = Math.max(0, efforts.indexOf(effort));
  return (
    <NamedSlider
      label={strings.chatEffort}
      stepNames={efforts.map((entry) => entry.label)}
      value={index}
      isDisabled={isDisabled || last < 1}
      onChange={(value) => {
        const next = efforts[value];
        if (next && !isDisabled) choice.chooseEffort(next.id);
      }}
    >
      <div {...hooks.slot('slider-header')} aria-hidden="true">
        <span {...hooks.slot('slider-label')}>{strings.chatEffort}</span>
        <span {...hooks.slot('slider-value')}>{effort.label}</span>
      </div>
      <SliderTrack {...hooks.slot('slider-track')}>
        <SliderFill {...hooks.slot('slider-fill')} />
        {efforts.map((entry, step) => (
          <span
            key={entry.id}
            {...hooks.slot('slider-mark', { inRange: step <= index })}
            // Functional position along the track, not styling.
            style={{ insetInlineStart: `${(step / Math.max(last, 1)) * 100}%` }}
            aria-hidden="true"
          />
        ))}
        <SliderThumb {...hooks.slot('slider-thumb')} />
      </SliderTrack>
      {info ? <p {...hooks.slot('slider-info')}>{info}</p> : null}
    </NamedSlider>
  );
}
