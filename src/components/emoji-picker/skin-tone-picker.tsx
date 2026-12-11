'use client';

import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import { Radio, RadioGroup } from '../../primitives/index.js';
import { isOneOf } from '../../utils/is-one-of.js';
import { skinTones, withSkinTone } from './emoji-catalog.js';
import { useEmojiPickerContext } from './emoji-picker-context.js';
import { emojiPickerHooks as hooks } from './emoji-picker-hooks.js';

/** The skin tone part: caller attributes and class go on the radio group. */
export type EmojiPickerSkinTonesProps = RefProps<HTMLDivElement> & BaseProps;

/** A row of raised-hand swatches, one radio per skin tone, for the enclosing picker. */
export function EmojiPickerSkinTones({ className, ...rest }: EmojiPickerSkinTonesProps) {
  const strings = useText(contentStrings);
  const { tone, setTone } = useEmojiPickerContext();
  return (
    <RadioGroup
      {...rest}
      {...hooks.slot('skin-tones', undefined, className)}
      aria-label={strings.skinTone}
      orientation="horizontal"
      value={tone}
      onChange={(value) => {
        if (isOneOf(skinTones, value)) setTone(value);
      }}
    >
      {skinTones.map((item) => (
        <Radio
          key={item}
          value={item}
          className={hooks.slotClass('skin-tone')}
          aria-label={strings.skinToneName(item)}
        >
          <span aria-hidden="true">{withSkinTone('✋', item)}</span>
        </Radio>
      ))}
    </RadioGroup>
  );
}
