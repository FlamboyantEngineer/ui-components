'use client';

import type { ReactNode } from 'react';
import { SparklesGlyph } from '../../core/glyphs.js';
import type { BaseProps, RefProps, Tone } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatModelPickerStrings } from '../../core/strings/index.js';
import type { IconSource } from '../icon/icon.js';
import { MenuPopover, MenuTrigger } from '../menu/menu.js';
import {
  ComposerControlButton,
  useMessageComposerControls,
} from '../message-composer/message-composer.js';
import { MetaLine } from '../meta-line/meta-line.js';
import type { ShortcutProps } from '../shortcut/shortcut.js';
import { ChatEffortSlider } from './chat-effort-slider.js';
import { ChatModelMenu, chatModelPickerHooks as hooks, toPartOrder } from './chat-model-menu.js';
import { useChatModelChoice } from './use-chat-model-choice.js';

/** A short mark beside a model's or an effort's name in the menu, such as "New" or "Recommended". */
export interface ChatModelChip {
  /** The chip's text, which joins the item's accessible name. */
  label: string;
  /** Defaults to `neutral`. */
  tone?: Tone | undefined;
  /** A decorative icon before the text. */
  icon?: IconSource;
}

/** A model the reader can send their messages to. */
export interface ChatModelOption {
  /** Identifies the model in `model`, `defaultModel` and `onModelChange`. */
  id: string;
  /** The model's name, on the trigger and in the menu. */
  label: string;
  /** What the model is good at, after its name in the menu. */
  description?: string | undefined;
  /** Drawn before the name on the trigger and in the menu; alone on the trigger while the composer is compact. */
  icon?: IconSource;
  /** Short marks after the name in the menu, such as "New" or "Preview". */
  chips?: readonly ChatModelChip[] | undefined;
  /** A keyboard chord the host binds to this model, shown at the end of its row. */
  shortcut?: ShortcutProps['chord'] | undefined;
  /** `common` (the default) lists the model in the menu itself, `more` in the More models submenu. */
  group?: ChatModelGroup | undefined;
  /** Keeps the model listed but out of reach. */
  isDisabled?: boolean | undefined;
  /** Why a disabled model is unavailable, shown in place of its description. */
  disabledReason?: string | undefined;
  /** The ids of the efforts the model takes. Undefined takes every listed effort; empty takes none. */
  efforts?: readonly string[] | undefined;
  /** The effort a switch to this model moves to when the current one does not apply. Defaults to its first. */
  defaultEffort?: string | undefined;
}

/** Where a model is listed: in the menu itself, or in the More models submenu. */
export type ChatModelGroup = 'common' | 'more';

/** A reasoning effort a model may take. */
export interface ChatEffortOption {
  /** Identifies the effort in `efforts`, `effort`, `defaultEffort` and `onEffortChange`. */
  id: string;
  /** The effort's name, on the trigger and in the menu. */
  label: string;
  /** What the effort trades, after its name in the menu. */
  description?: string | undefined;
  /** Short marks after the name in the menu, such as "Recommended" or a usage warning. */
  chips?: readonly ChatModelChip[] | undefined;
  /**
   * How the effort slider's fill looks while this effort is chosen: `gradient`, a blue-to-purple
   * gradient, or `sparkles`, that gradient with sparkles floating in it and no step marks. Any
   * effort may set it, at any step. Defaults to the accent.
   */
  sliderFill?: ChatEffortSliderFill | undefined;
}

/** A distinct look for the effort slider's fill: a gradient, or a gradient with sparkles. */
export type ChatEffortSliderFill = 'gradient' | 'sparkles';

/**
 * How the menu lays out its parts: `sections`, a titled section each, or `submenus`, the common
 * models first, then an Effort item and a More models item that open their own submenus.
 */
export type ChatModelMenuStyle = 'sections' | 'submenus';

/** How the effort is chosen: from menu items, or along a slider with a step per effort. */
export type ChatEffortDisplay = 'menu' | 'slider';

/** A part of the menu, for `order`: the common models, the effort, and the More models submenu. */
export type ChatModelPickerPart = 'models' | 'effort' | 'more';

export interface ChatModelPickerProps extends RefProps<HTMLButtonElement>, BaseProps {
  /** The models, in menu order. */
  models: readonly ChatModelOption[];
  /** The reasoning efforts, in menu order. Without them no model takes an effort. */
  efforts?: readonly ChatEffortOption[] | undefined;
  /** The current model's id, controlled. */
  model?: string | undefined;
  /** The model at first, uncontrolled. Defaults to the first available model. */
  defaultModel?: string | undefined;
  /** Called with the id of the model the reader chooses. */
  onModelChange?: ((model: string) => void) | undefined;
  /** The current effort's id, controlled. */
  effort?: string | undefined;
  /** The effort at first, uncontrolled. Defaults to the model's default effort. */
  defaultEffort?: string | undefined;
  /** Reports an effort choice or a fallback after the host commits a controlled model change. */
  onEffortChange?: ((effort: string) => void) | undefined;
  /** Keeps the uncontrolled model and effort in the provider's storage under this key. */
  persistKey?: string | undefined;
  /**
   * Refuses to open the menu and closes an open one; the composer's own disabled state does as
   * well. Enabled again, the picker leaves the menu closed.
   */
  isDisabled?: boolean | undefined;
  /** How the menu lays out its parts. Defaults to `sections`. */
  menuStyle?: ChatModelMenuStyle | undefined;
  /** How the effort is chosen. Defaults to `menu`. */
  effortDisplay?: ChatEffortDisplay | undefined;
  /** The order of the menu's parts. Parts it leaves out follow in their default order. */
  order?: readonly ChatModelPickerPart[] | undefined;
  /** Info text at the head of the common models. */
  modelsInfo?: ReactNode;
  /** Info text at the head of the efforts, or beside the effort slider. */
  effortInfo?: ReactNode;
  /** Info text at the head of the More models submenu. */
  moreModelsInfo?: ReactNode;
  /**
   * Whether the stylesheet may animate the effort slider, such as its floating sparkles. Defaults
   * to `true`; a reader's reduced-motion preference stills it as well.
   */
  animated?: boolean | undefined;
}

/**
 * A compact composer control that shows the current model, and its effort when the model takes one,
 * or the model's icon alone while the composer is compact, and opens a menu to choose them: the
 * models with their descriptions, chips and unavailable reasons, the efforts the chosen model takes
 * (items or a slider) and the less used models in a More models submenu, in the order the caller
 * sets. Each choice is controlled or held, optionally in the provider's storage.
 */
export function ChatModelPicker(props: ChatModelPickerProps) {
  const { className, id, ref, menuStyle = 'sections', effortDisplay = 'menu' } = props;
  const strings = useText(chatModelPickerStrings);
  const composer = useMessageComposerControls();
  // Disabled itself or with its composer: the trigger refuses to open and an open menu closes.
  const isDisabled = Boolean(props.isDisabled) || composer.isDisabled;
  const choice = useChatModelChoice(props);
  const { model, effort } = choice;
  if (!model) return null;
  const name = strings.chatModelTrigger(model.label, effort?.label);
  const order = toPartOrder(props.order);
  const slider =
    effortDisplay === 'slider' && effort ? (
      <ChatEffortSlider
        choice={choice}
        info={props.effortInfo}
        isDisabled={isDisabled}
        animated={props.animated ?? true}
      />
    ) : null;
  const sliderFirst = order[0] === 'effort';
  return (
    <MenuTrigger isDisabled={isDisabled}>
      <ComposerControlButton
        {...hooks.root({
          className,
          props,
          data: { hasEffort: effort !== undefined, compact: composer.isCompact, menuStyle },
        })}
        id={id}
        ref={ref}
        icon={model.icon}
        compactIcon={model.icon ?? SparklesGlyph}
        name={name}
        hasMenu
        isDisabled={isDisabled}
        // Disabled on its own, it stays focusable, so focus returns to it as its open menu closes.
        focusableWhenDisabled={!composer.isDisabled}
      >
        <MetaLine
          items={[
            <span key="model" {...hooks.slot('model')}>
              {model.label}
            </span>,
            effort ? (
              <span key="effort" {...hooks.slot('effort')}>
                {effort.label}
              </span>
            ) : null,
          ]}
        />
      </ComposerControlButton>
      <MenuPopover placement="top start">
        {sliderFirst ? slider : null}
        <ChatModelMenu
          props={props}
          menuStyle={menuStyle}
          showEfforts={effortDisplay === 'menu'}
          order={order}
          choice={choice}
          isDisabled={isDisabled}
        />
        {sliderFirst ? null : slider}
      </MenuPopover>
    </MenuTrigger>
  );
}
