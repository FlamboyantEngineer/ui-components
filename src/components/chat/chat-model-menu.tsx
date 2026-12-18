'use client';

import type { ReactNode } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { ChatModelPickerStrings } from '../../core/strings/chat-model-picker.js';
import { chatModelPickerStrings } from '../../core/strings/index.js';
import { Badge } from '../badge/badge.js';
import {
  Menu,
  MenuItem,
  MenuPopover,
  MenuSection,
  MenuSeparator,
  SubmenuTrigger,
} from '../menu/menu.js';
import type {
  ChatEffortOption,
  ChatModelChip,
  ChatModelMenuStyle,
  ChatModelOption,
  ChatModelPickerPart,
  ChatModelPickerProps,
} from './chat-model-picker.js';
import type { ChatModelChoice } from './use-chat-model-choice.js';

export const chatModelPickerHooks = createHooks('chat-model-picker', [
  'model',
  'effort',
  'menu',
  'submenu',
  'chip',
  'slider',
  'slider-header',
  'slider-label',
  'slider-value',
  'slider-track',
  'slider-fill',
  'slider-mark',
  'slider-thumb',
  'slider-sparkle',
  'slider-info',
]);
const hooks = chatModelPickerHooks;

const defaultOrder: readonly ChatModelPickerPart[] = ['models', 'effort', 'more'];

/** The caller's order of the parts, each once, then the parts it left out in their default order. */
export function toPartOrder(
  order: readonly ChatModelPickerPart[] | undefined,
): readonly ChatModelPickerPart[] {
  return [...new Set([...(order ?? []), ...defaultOrder])];
}

// Menu keys start with their section, so a model and an effort may share an id.
const modelPrefix = 'model:';
const effortPrefix = 'effort:';

/** A model's or an effort's name followed by its chips, each a small badge. */
function renderLabel(label: string, chips: readonly ChatModelChip[] | undefined) {
  return (
    <>
      {label}
      {chips?.map((chip) => (
        <span key={chip.label}>
          {' '}
          <Badge
            size="sm"
            tone={chip.tone ?? 'neutral'}
            startIcon={chip.icon}
            className={hooks.slotClass('chip')}
          >
            {chip.label}
          </Badge>
        </span>
      ))}
    </>
  );
}

/** A model's menu item: its name with its chips, then its description or why it is unavailable. */
function renderModelItem(model: ChatModelOption) {
  return (
    <MenuItem
      key={model.id}
      id={modelPrefix + model.id}
      textValue={model.label}
      icon={model.icon}
      shortcut={model.shortcut}
      description={
        model.isDisabled ? (model.disabledReason ?? model.description) : model.description
      }
      isDisabled={model.isDisabled}
      // An unavailable model stays reachable by arrow keys, so its reason can be read.
      focusableWhenDisabled
    >
      {renderLabel(model.label, model.chips)}
    </MenuItem>
  );
}

function renderEffortItem(effort: ChatEffortOption) {
  return (
    <MenuItem
      key={effort.id}
      id={effortPrefix + effort.id}
      textValue={effort.label}
      description={effort.description}
    >
      {renderLabel(effort.label, effort.chips)}
    </MenuItem>
  );
}

interface ChatModelMenuProps {
  props: ChatModelPickerProps;
  menuStyle: ChatModelMenuStyle;
  /** The efforts are menu items, rather than a slider beside the menu. */
  showEfforts: boolean;
  order: readonly ChatModelPickerPart[];
  choice: ChatModelChoice;
  isDisabled: boolean;
}

/** An item that opens a submenu holding one section, such as the efforts or the More models. */
function SubmenuPart(props: {
  id: string;
  label: string;
  /** The current choice inside, at the item's end. */
  value: string | undefined;
  info: ReactNode;
  selectedKey: string | undefined;
  onAction: (key: Key) => void;
  menuStyle: ChatModelMenuStyle;
  children: ReactNode;
}) {
  return (
    <SubmenuTrigger>
      <MenuItem id={props.id} textValue={props.label} trailing={props.value}>
        {props.label}
      </MenuItem>
      <MenuPopover>
        <Menu
          className={hooks.slotClass('submenu')}
          data-menu-style={props.menuStyle}
          onAction={props.onAction}
        >
          <MenuSection
            aria-label={props.label}
            description={props.info}
            selectionMode="single"
            selectedKeys={props.selectedKey ? [props.selectedKey] : []}
          >
            {props.children}
          </MenuSection>
        </Menu>
      </MenuPopover>
    </SubmenuTrigger>
  );
}

interface PartContext {
  props: ChatModelPickerProps;
  isSubmenus: boolean;
  showEfforts: boolean;
  choice: ChatModelChoice;
  strings: ChatModelPickerStrings;
  choose: (key: Key) => void;
}

/** The common models: a single selection, titled in the sections style. */
function renderModelsPart({ props, isSubmenus, choice, strings }: PartContext) {
  const common = props.models.filter((entry) => entry.group !== 'more');
  if (common.length === 0) return null;
  const { model } = choice;
  return (
    <MenuSection
      key="models"
      id="models"
      title={isSubmenus ? undefined : strings.chatModel}
      aria-label={strings.chatModel}
      description={props.modelsInfo}
      selectionMode="single"
      selectedKeys={model ? [modelPrefix + model.id] : []}
    >
      {common.map(renderModelItem)}
    </MenuSection>
  );
}

/** The efforts: a titled section, or an Effort item opening them in the submenus style. */
function renderEffortPart({
  props,
  isSubmenus,
  showEfforts,
  choice,
  strings,
  choose,
}: PartContext) {
  const { effort } = choice;
  if (!effort || !showEfforts) return null;
  const key = effortPrefix + effort.id;
  if (isSubmenus) {
    return (
      <SubmenuPart
        key="effort"
        id="effort"
        label={strings.chatEffort}
        value={effort.label}
        info={props.effortInfo}
        selectedKey={key}
        onAction={choose}
        menuStyle="submenus"
      >
        {choice.efforts.map(renderEffortItem)}
      </SubmenuPart>
    );
  }
  return (
    <MenuSection
      key="efforts"
      id="efforts"
      title={strings.chatEffort}
      description={props.effortInfo}
      selectionMode="single"
      selectedKeys={[key]}
    >
      {choice.efforts.map(renderEffortItem)}
    </MenuSection>
  );
}

/** The More models item and its submenu, with the current model's name while it is one of them. */
function renderMorePart({ props, isSubmenus, choice, strings, choose }: PartContext) {
  const more = props.models.filter((entry) => entry.group === 'more');
  if (more.length === 0) return null;
  const { model } = choice;
  return (
    <SubmenuPart
      key="more"
      id="more"
      label={strings.chatMoreModels}
      value={model?.group === 'more' ? model.label : undefined}
      info={props.moreModelsInfo}
      selectedKey={model ? modelPrefix + model.id : undefined}
      onAction={choose}
      menuStyle={isSubmenus ? 'submenus' : 'sections'}
    >
      {more.map(renderModelItem)}
    </SubmenuPart>
  );
}

const partRenderers: Record<ChatModelPickerPart, (context: PartContext) => ReactNode> = {
  models: renderModelsPart,
  effort: renderEffortPart,
  more: renderMorePart,
};

/**
 * The menu: the common models, the efforts while the current model takes one and they are items,
 * and the More models submenu, in the caller's order. With `sections` each is a titled section and
 * the More models an item that opens its own submenu; with `submenus` the models are untitled and
 * the efforts open from an Effort item, the parts apart by separators.
 */
export function ChatModelMenu({
  props,
  menuStyle,
  showEfforts,
  order,
  choice,
  isDisabled,
}: ChatModelMenuProps) {
  const strings = useText(chatModelPickerStrings);
  const choose = (key: Key) => {
    // A menu still open as the picker becomes disabled closes; its items choose nothing meanwhile.
    if (isDisabled) return;
    const value = String(key);
    if (value.startsWith(modelPrefix)) choice.chooseModel(value.slice(modelPrefix.length));
    else if (value.startsWith(effortPrefix)) choice.chooseEffort(value.slice(effortPrefix.length));
  };
  const isSubmenus = menuStyle === 'submenus';
  const context = { props, isSubmenus, showEfforts, choice, strings, choose };
  const drawn = order.map((part) => partRenderers[part](context)).filter((part) => part !== null);
  return (
    <Menu
      className={hooks.slotClass('menu')}
      data-menu-style={menuStyle}
      onAction={choose}
      shouldCloseOnSelect
    >
      {isSubmenus
        ? drawn.flatMap((part, index) =>
            index === 0 ? [part] : [<MenuSeparator key={`rule-${index}`} />, part],
          )
        : drawn}
    </Menu>
  );
}
