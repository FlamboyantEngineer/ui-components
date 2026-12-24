'use client';

import type { ReactNode } from 'react';
import { useText } from '../../core/provider.js';
import { chatModelPickerStrings } from '../../core/strings/index.js';
import { SliderFill, SliderThumb, SliderTrack } from '../../primitives/index.js';
import { type AdaptableSliderState, AdaptedSlider } from '../../utils/adapted-slider.js';
import { chatModelPickerHooks as hooks } from './chat-model-menu.js';
import type { ChatModelChoice } from './use-chat-model-choice.js';

interface ChatEffortSliderProps {
  choice: ChatModelChoice;
  info: ReactNode;
  isDisabled: boolean;
  animated: boolean;
}

/** How many sparkles float in a `sparkles` fill; the stylesheet places each by its position. */
const SPARKLE_COUNT = 8;

/** Each step's name, read aloud in place of its number. */
function nameSteps(
  state: AdaptableSliderState,
  efforts: ChatModelChoice['efforts'],
): Partial<AdaptableSliderState> {
  return {
    getThumbValueLabel: (index) =>
      efforts[state.getThumbValue(index)]?.label ?? state.getThumbValueLabel(index),
  };
}

/**
 * The efforts the current model takes as a slider, one step each in their order, with the current
 * effort's name above the track and a mark at every step. Moving the thumb chooses the effort
 * there. The chosen effort's `sliderFill` names the fill's look; a `sparkles` fill holds the
 * sparkles the stylesheet floats while `animated`, in place of the marks.
 */
export function ChatEffortSlider({ choice, info, isDisabled, animated }: ChatEffortSliderProps) {
  const strings = useText(chatModelPickerStrings);
  const { efforts, effort } = choice;
  if (!effort) return null;
  const last = efforts.length - 1;
  const index = Math.max(0, efforts.indexOf(effort));
  const isOff = isDisabled || last < 1;
  const sparkles = effort.sliderFill === 'sparkles';
  return (
    <AdaptedSlider
      slot={hooks.slot('slider', { disabled: isOff, fill: effort.sliderFill, animated })}
      adapt={(state) => nameSteps(state, efforts)}
      aria-label={strings.chatEffort}
      minValue={0}
      maxValue={Math.max(last, 1)}
      step={1}
      value={index}
      isDisabled={isOff}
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
        <SliderFill {...hooks.slot('slider-fill')}>
          {sparkles
            ? Array.from({ length: SPARKLE_COUNT }, (_, sparkle) => (
                <span key={sparkle} {...hooks.slot('slider-sparkle')} aria-hidden="true" />
              ))
            : null}
        </SliderFill>
        {sparkles
          ? null
          : efforts.map((entry, step) => (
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
    </AdaptedSlider>
  );
}
