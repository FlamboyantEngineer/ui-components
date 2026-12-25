// Every component hands `ref` to its root. A component whose own test calls `expectRootProps`, which
// checks the ref too, has no row here.

import { render, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnnotationLayer, AnnotationMargin } from '../src/components/annotation-layer/index.js';
import { Attachment } from '../src/components/attachment/attachment.js';
import { Avatar } from '../src/components/avatar/avatar.js';
import { Button } from '../src/components/button/button.js';
import { Card, CardGrid, CardGridItem, CardTitle } from '../src/components/card/index.js';
import { CascaderField } from '../src/components/cascader-field/cascader-field.js';
import { CharacterGrid } from '../src/components/character-grid/character-grid.js';
import { Chat } from '../src/components/chat/chat.js';
import { ChatCitation } from '../src/components/chat/chat-citation.js';
import { ChatHeader } from '../src/components/chat/chat-header.js';
import { ChatList } from '../src/components/chat/chat-list.js';
import { ChatMessageActions } from '../src/components/chat/chat-message-actions.js';
import { ChatModelPicker } from '../src/components/chat/chat-model-picker.js';
import { ChatParts } from '../src/components/chat/chat-parts.js';
import { ChatPlan } from '../src/components/chat/chat-plan.js';
import { ChatQuestion } from '../src/components/chat/chat-question.js';
import { ChatReasoning } from '../src/components/chat/chat-reasoning.js';
import { ChatStatusLine } from '../src/components/chat/chat-status-line.js';
import { ChatSteps } from '../src/components/chat/chat-steps.js';
import { ChatToolCall } from '../src/components/chat/chat-tool-call.js';
import { ChatQuote } from '../src/components/chat-transcript/chat-quote.js';
import { Choice, ChoiceGroup } from '../src/components/choice-group/index.js';
import { CodeEditor } from '../src/components/code-editor/code-editor.js';
import {
  ColorSwatchPicker,
  ColorSwatchPickerItem,
} from '../src/components/color-swatch/color-swatch-picker.js';
import { CommandPalette } from '../src/components/command-palette/command-palette.js';
import { CompletionList } from '../src/components/completion-list/completion-list.js';
import { ContextMenu } from '../src/components/context-menu/context-menu.js';
import { createMenuController } from '../src/components/context-menu/menu-controller.js';
import { DateTimeField } from '../src/components/date-time-field/date-time-field.js';
import { DescriptionList, DescriptionRow } from '../src/components/description-list/index.js';
import { DiagramPaletteItem } from '../src/components/diagram-canvas/index.js';
import { Dialog } from '../src/components/dialog/dialog.js';
import {
  Disclosure,
  DisclosureHeader,
  DisclosurePanel,
  DisclosureTitle,
} from '../src/components/disclosure/index.js';
import { DockPanel, DockPanelPane } from '../src/components/dock-panel/index.js';
import { Drawer, DrawerTrigger } from '../src/components/drawer/drawer.js';
import {
  EmojiPicker,
  EmojiPickerBody,
  EmojiPickerPreview,
  EmojiPickerSearch,
  EmojiPickerSkinTones,
} from '../src/components/emoji-picker/index.js';
import { FieldPreviousValue } from '../src/components/field/field-previous-value.js';
import { FileField } from '../src/components/file-field/file-field.js';
import { GridSizePicker } from '../src/components/grid-size-picker/grid-size-picker.js';
import { HoverCard, HoverCardTrigger } from '../src/components/hover-card/hover-card.js';
import { PreviewTrigger } from '../src/components/hover-card/preview-trigger.js';
import { ImageHotspots } from '../src/components/image-hotspots/image-hotspots.js';
import { InlineEdit } from '../src/components/inline-edit/inline-edit.js';
import { ListView, ListViewItem, ListViewSection } from '../src/components/list-row/index.js';
import { LoadingRegion } from '../src/components/loading-overlay/index.js';
import { MaskedTextField } from '../src/components/masked-text-field/masked-text-field.js';
import { MediaViewer } from '../src/components/media-viewer/media-viewer.js';
import { Menu, MenuItem, MenuSection, MenuSeparator } from '../src/components/menu/index.js';
import {
  MessageComposer,
  MessageComposerAttachButton,
  MessageComposerEmojiButton,
  MessageComposerMenuButton,
  MessageComposerSelect,
  MessageComposerSendButton,
  MessageComposerToggle,
} from '../src/components/message-composer/index.js';
import { MultiDateField } from '../src/components/multi-date-field/multi-date-field.js';
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
} from '../src/components/navigation-menu/index.js';
import {
  NavigationRail,
  NavigationRailGroup,
  NavigationRailItem,
  NavigationRailSection,
} from '../src/components/navigation-rail/index.js';
import { PeriodField } from '../src/components/period-field/period-field.js';
import { Popover, PopoverTrigger } from '../src/components/popover/popover.js';
import { PortalHost } from '../src/components/portal/portal.js';
import { ProblemList } from '../src/components/problem-list/problem-list.js';
import { Meter } from '../src/components/progress-bar/progress-bar.js';
import {
  PropertyCard,
  PropertyGroup,
  PropertyIconGroup,
  PropertyPanel,
  PropertyRow,
  PropertySection,
  PropertyStrip,
  PropertyStripCell,
} from '../src/components/property-panel/index.js';
import { RatingField } from '../src/components/rating-field/index.js';
import { RelativeDateField } from '../src/components/relative-date-field/relative-date-field.js';
import { FormatToolbar, InsertMenuButton } from '../src/components/rich-text-editor/index.js';
import { RichTextEditor } from '../src/components/rich-text-editor/rich-text-editor.js';
import { SearchField } from '../src/components/search-field/search-field.js';
import { StepListEditor } from '../src/components/step-list-editor/step-list-editor.js';
import { TimeZoneField } from '../src/components/time-zone-field/time-zone-field.js';
import { createToastQueue, ToastRegion } from '../src/components/toast/toast.js';
import {
  ToolbarRow,
  ToolbarRowGroup,
  ToolbarRowSeparator,
} from '../src/components/toolbar-row/toolbar-row.js';
import { Tour } from '../src/components/tour/tour.js';
import { TransferList } from '../src/components/transfer-list/transfer-list.js';
import { ZoomControl } from '../src/components/zoom-control/zoom-control.js';
import { PlusGlyph } from '../src/core/glyphs.js';
import { requireDefined } from '../src/utils/require-defined.js';
import { assistantPeople, getNow, helper } from './chat-fixtures.js';
import { nameQuestion } from './chat-question-fixtures.js';
import { toolCallBase } from './chat-tool-call-fixtures.js';
import { stubMedia } from './match-media.js';
import { IntersectionObserverStub } from './observers.js';

/** Hands the element a ref receives to `onElement`; a callback fits every root's element type. */
type RefTo = (element: Element | null) => void;

interface RootRefCase {
  /** Renders the component with `ref` on it. */
  element: (ref: RefTo) => ReactElement;
  /** The component's root hook class; its first element in the document is the root. */
  root: string;
}

const source = { id: 'rail', title: 'Coastal rail timetable', url: '/guides/rail' };
const step = { id: 'plan', label: 'Plan the route', status: 'done' } as const;
const conversation = { id: 'ana', title: 'Ana Lima', participants: [{ id: 'ana', name: 'Ana' }] };
const report = { id: 'report', name: 'Trip plan.pdf', mediaType: 'application/pdf', size: 482 };
const model = { id: 'swift', label: 'Swift' };

/** A context menu controller already open at a point, with one entry. */
function openController() {
  const controller = createMenuController();
  controller.open({ x: 10, y: 10 }, { items: [{ id: 'copy', label: 'Copy' }] });
  return controller;
}

/** A toast queue holding one toast. */
function queueWithToast() {
  const queue = createToastQueue({ defaultTimeout: 0 });
  queue.add({ title: 'Saved' });
  return queue;
}

const cases = {
  Chat: {
    element: (ref) => (
      <Chat ref={ref} participants={assistantPeople} currentUserId="sam" messages={[]} />
    ),
    root: 'ui-chat',
  },
  Attachment: {
    element: (ref) => <Attachment ref={ref} {...report} />,
    root: 'ui-attachment',
  },
  ChatCitation: {
    element: (ref) => <ChatCitation ref={ref} source={source} index={1} />,
    root: 'ui-chat-citation',
  },
  ChatHeader: {
    element: (ref) => <ChatHeader ref={ref} title="Trip helper" participants={[helper]} />,
    root: 'ui-chat-header',
  },
  ChatList: {
    element: (ref) => <ChatList ref={ref} conversations={[conversation]} getNow={getNow} />,
    root: 'ui-chat-list',
  },
  ChatMessageActions: {
    element: (ref) => <ChatMessageActions ref={ref} onReply={() => {}} />,
    root: 'ui-chat-message-actions',
  },
  ChatModelPicker: {
    element: (ref) => <ChatModelPicker ref={ref} models={[model]} />,
    root: 'ui-chat-model-picker',
  },
  ChatParts: {
    element: (ref) => <ChatParts ref={ref} parts={[{ type: 'text', text: 'Hello' }]} />,
    root: 'ui-chat-parts',
  },
  ChatPlan: {
    element: (ref) => <ChatPlan ref={ref} steps={[step]} />,
    root: 'ui-chat-plan',
  },
  ChatQuestion: {
    element: (ref) => (
      <ChatQuestion ref={ref} id="ask" questions={[nameQuestion]} status="pending" />
    ),
    root: 'ui-chat-question',
  },
  ChatQuoteButton: {
    element: (ref) => (
      <ChatQuote ref={ref} authorName="Ana" excerpt="Lunch at noon?" onPress={() => {}} />
    ),
    root: 'ui-chat-quote',
  },
  ChatReasoning: {
    element: (ref) => <ChatReasoning ref={ref} text="Thinking it through" status="complete" />,
    root: 'ui-chat-reasoning',
  },
  ChatStatusLine: {
    element: (ref) => <ChatStatusLine ref={ref} text="Searching" />,
    root: 'ui-chat-status-line',
  },
  ChatSteps: {
    element: (ref) => <ChatSteps ref={ref}>Steps</ChatSteps>,
    root: 'ui-chat-steps',
  },
  ChatToolCall: {
    element: (ref) => <ChatToolCall ref={ref} {...toolCallBase} status="succeeded" />,
    root: 'ui-chat-tool-call',
  },
  CommandPalette: {
    element: (ref) => (
      <CommandPalette ref={ref} items={[{ id: 'new', label: 'New file' }]} defaultOpen />
    ),
    root: 'ui-command-palette',
  },
  ContextMenu: {
    element: (ref) => <ContextMenu ref={ref} controller={openController()} />,
    root: 'ui-menu-popover',
  },
  Drawer: {
    element: (ref) => (
      <DrawerTrigger defaultOpen>
        <Button>Filters</Button>
        <Drawer ref={ref} title="Filters">
          Body
        </Drawer>
      </DrawerTrigger>
    ),
    root: 'ui-drawer',
  },
  EmojiPicker: {
    element: (ref) => <EmojiPicker ref={ref} loadEmoji={() => new Promise(() => {})} />,
    root: 'ui-emoji-picker',
  },
  EmojiPickerBody: {
    element: (ref) => (
      <EmojiPicker loadEmoji={() => new Promise(() => {})}>
        <EmojiPickerBody ref={ref} />
      </EmojiPicker>
    ),
    root: 'ui-emoji-picker__message',
  },
  EmojiPickerPreview: {
    element: (ref) => (
      <EmojiPicker loadEmoji={() => new Promise(() => {})}>
        <EmojiPickerPreview ref={ref} />
      </EmojiPicker>
    ),
    root: 'ui-emoji-picker__preview',
  },
  EmojiPickerSkinTones: {
    element: (ref) => (
      <EmojiPicker loadEmoji={() => new Promise(() => {})}>
        <EmojiPickerSkinTones ref={ref} />
      </EmojiPicker>
    ),
    root: 'ui-emoji-picker__skin-tones',
  },
  HoverCard: {
    element: (ref) => (
      <HoverCardTrigger defaultOpen>
        <Button>Owner</Button>
        <HoverCard ref={ref} aria-label="Preview">
          Ana
        </HoverCard>
      </HoverCardTrigger>
    ),
    root: 'ui-hover-card',
  },
  Menu: {
    element: (ref) => (
      <Menu ref={ref} aria-label="Edit">
        <MenuItem id="cut">Cut</MenuItem>
      </Menu>
    ),
    root: 'ui-menu',
  },
  MenuItem: {
    element: (ref) => (
      <Menu aria-label="Edit">
        <MenuItem ref={ref} id="cut">
          Cut
        </MenuItem>
      </Menu>
    ),
    root: 'ui-menu-item',
  },
  MenuSection: {
    element: (ref) => (
      <Menu aria-label="Edit">
        <MenuSection ref={ref} title="Clipboard">
          <MenuItem id="cut">Cut</MenuItem>
        </MenuSection>
      </Menu>
    ),
    root: 'ui-menu-section',
  },
  MenuSeparator: {
    element: (ref) => (
      <Menu aria-label="Edit">
        <MenuItem id="cut">Cut</MenuItem>
        <MenuSeparator ref={ref} />
        <MenuItem id="undo">Undo</MenuItem>
      </Menu>
    ),
    root: 'ui-menu-separator',
  },
  Dialog: {
    element: (ref) => (
      <Dialog ref={ref} title="Settings" isOpen>
        Body
      </Dialog>
    ),
    root: 'ui-dialog',
  },
  Popover: {
    element: (ref) => (
      <PopoverTrigger defaultOpen>
        <Button>Filters</Button>
        <Popover ref={ref} title="Filters">
          Body
        </Popover>
      </PopoverTrigger>
    ),
    root: 'ui-popover',
  },
  ToastRegion: {
    element: (ref) => <ToastRegion ref={ref} queue={queueWithToast()} />,
    root: 'ui-toast-region',
  },
  Tour: {
    element: (ref) => (
      <>
        <button type="button" id="share">
          Share
        </button>
        <Tour
          ref={ref}
          steps={[{ target: '#share', title: 'Share', content: 'Send it.' }]}
          defaultOpen
        />
      </>
    ),
    root: 'ui-tour',
  },
  PreviewTrigger: {
    element: (ref) => (
      <PreviewTrigger ref={ref} preview={<Card title="Ana" />}>
        Ana
      </PreviewTrigger>
    ),
    root: 'ui-preview-trigger',
  },
} satisfies Record<string, RootRefCase>;

/** Fields: each forwards `ref` to the root of the `Field` it renders. */
const fieldCases = {
  RatingField: { element: (ref) => <RatingField ref={ref} label="Quality" />, root: 'ui-field' },
  PeriodField: { element: (ref) => <PeriodField ref={ref} label="Period" />, root: 'ui-field' },
  TimeZoneField: { element: (ref) => <TimeZoneField ref={ref} label="Zone" />, root: 'ui-field' },
  CascaderField: {
    element: (ref) => <CascaderField ref={ref} label="Place" options={[]} />,
    root: 'ui-field',
  },
  CodeEditor: { element: (ref) => <CodeEditor ref={ref} label="Query" />, root: 'ui-field' },
  DateTimeField: { element: (ref) => <DateTimeField ref={ref} label="Due" />, root: 'ui-field' },
  FileField: {
    element: (ref) => <FileField ref={ref} label="Attachments" onSelect={() => {}} />,
    root: 'ui-field',
  },
  MaskedTextField: {
    element: (ref) => <MaskedTextField ref={ref} label="Code" mask="999-999" />,
    root: 'ui-field',
  },
  MultiDateField: {
    element: (ref) => <MultiDateField ref={ref} label="Days" />,
    root: 'ui-field',
  },
  RelativeDateField: {
    element: (ref) => <RelativeDateField ref={ref} label="Due" />,
    root: 'ui-field',
  },
  RichTextEditor: {
    element: (ref) => <RichTextEditor ref={ref} label="Notes" />,
    root: 'ui-field',
  },
} satisfies Record<string, RootRefCase>;

/** Inputs that are not built on `Field`. */
const inputCases = {
  Choice: {
    element: (ref) => (
      <ChoiceGroup label="Size">
        <Choice ref={ref} value="small">
          Small
        </Choice>
      </ChoiceGroup>
    ),
    root: 'ui-choice',
  },
  ChoiceInMultipleGroup: {
    element: (ref) => (
      <ChoiceGroup label="Toppings" selectionMode="multiple">
        <Choice ref={ref} value="olives">
          Olives
        </Choice>
      </ChoiceGroup>
    ),
    root: 'ui-choice',
  },
  ColorSwatchPickerItem: {
    element: (ref) => (
      <ColorSwatchPicker aria-label="Colors">
        <ColorSwatchPickerItem ref={ref} color="#ff0000" />
      </ColorSwatchPicker>
    ),
    root: 'ui-color-swatch-picker__item',
  },
  EmojiPickerSearch: {
    element: (ref) => (
      <EmojiPicker loadEmoji={() => new Promise(() => {})}>
        <EmojiPickerSearch ref={ref} />
      </EmojiPicker>
    ),
    root: 'ui-emoji-picker__search',
  },
  FieldPreviousValue: {
    element: (ref) => <FieldPreviousValue ref={ref}>Apple</FieldPreviousValue>,
    root: 'ui-field-previous-value',
  },
  GridSizePicker: {
    element: (ref) => <GridSizePicker ref={ref} onSelect={() => {}} />,
    root: 'ui-grid-size-picker',
  },
  SearchField: {
    element: (ref) => <SearchField ref={ref} label="Search" />,
    root: 'ui-search-field',
  },
} satisfies Record<string, RootRefCase>;

/** Composer controls, placed in a composer's start controls. */
function inComposer(control: ReactElement) {
  return <MessageComposer aria-label="Message" startControls={control} onAttach={() => {}} />;
}

/** Panels, collections, content and the composer's controls. */
const panelCases = {
  AnnotationMargin: {
    element: (ref) => (
      <AnnotationLayer annotations={[]}>
        <p>Text</p>
        <AnnotationMargin ref={ref} renderCard={() => 'Note'} />
      </AnnotationLayer>
    ),
    root: 'ui-annotation-layer__margin',
  },
  CardGridItem: {
    element: (ref) => (
      <CardGrid aria-label="Cards">
        <CardGridItem ref={ref} id="tea" textValue="Tea">
          <Card title="Tea">Green</Card>
        </CardGridItem>
      </CardGrid>
    ),
    root: 'ui-card-grid-item',
  },
  CardTitle: {
    element: (ref) => <Card header={<CardTitle ref={ref}>Report</CardTitle>}>Body</Card>,
    root: 'ui-card__title',
  },
  CharacterGrid: {
    element: (ref) => <CharacterGrid ref={ref} categories={[]} onSelect={() => {}} />,
    root: 'ui-character-grid',
  },
  DescriptionRow: {
    element: (ref) => (
      <DescriptionList>
        <DescriptionRow ref={ref} label="Title">
          Value
        </DescriptionRow>
      </DescriptionList>
    ),
    root: 'ui-description-list__row',
  },
  DiagramPaletteItem: {
    element: (ref) => <DiagramPaletteItem ref={ref} type="tank" label="Tank" />,
    root: 'ui-diagram-canvas__palette-item',
  },
  DisclosureHeader: {
    element: (ref) => (
      <Disclosure>
        <DisclosureHeader ref={ref}>
          <DisclosureTitle>Notes</DisclosureTitle>
        </DisclosureHeader>
        <DisclosurePanel>Body</DisclosurePanel>
      </Disclosure>
    ),
    root: 'ui-disclosure__header',
  },
  DisclosurePanel: {
    element: (ref) => (
      <Disclosure>
        <DisclosureTitle>Notes</DisclosureTitle>
        <DisclosurePanel ref={ref}>Body</DisclosurePanel>
      </Disclosure>
    ),
    root: 'ui-disclosure__panel',
  },
  DisclosureTitle: {
    element: (ref) => (
      <Disclosure>
        <DisclosureTitle ref={ref}>Notes</DisclosureTitle>
        <DisclosurePanel>Body</DisclosurePanel>
      </Disclosure>
    ),
    root: 'ui-disclosure__heading',
  },
  DockPanel: {
    element: (ref) => (
      <DockPanel ref={ref} label="Details">
        <DockPanelPane id="notes" label="Notes" icon={PlusGlyph}>
          Notes
        </DockPanelPane>
      </DockPanel>
    ),
    root: 'ui-dock-panel',
  },
  DockPanelPane: {
    element: (ref) => (
      <DockPanel label="Details">
        <DockPanelPane ref={ref} id="notes" label="Notes" icon={PlusGlyph}>
          Notes
        </DockPanelPane>
      </DockPanel>
    ),
    root: 'ui-dock-panel__pane',
  },
  InlineEdit: {
    element: (ref) => <InlineEdit ref={ref} label="Title" value="Rye loaf" onSave={() => {}} />,
    root: 'ui-inline-edit',
  },
  ListView: {
    element: (ref) => (
      <ListView ref={ref} aria-label="Fruit">
        <ListViewItem id="apple" title="Apple" />
      </ListView>
    ),
    root: 'ui-list-view',
  },
  ListViewItem: {
    element: (ref) => (
      <ListView aria-label="Fruit">
        <ListViewItem ref={ref} id="apple" title="Apple" />
      </ListView>
    ),
    root: 'ui-list-view-item',
  },
  ListViewSection: {
    element: (ref) => (
      <ListView aria-label="Fruit">
        <ListViewSection ref={ref} title="Pome">
          <ListViewItem id="apple" title="Apple" />
        </ListViewSection>
      </ListView>
    ),
    root: 'ui-list-view-section',
  },
  LoadingRegion: {
    element: (ref) => <LoadingRegion ref={ref}>Body</LoadingRegion>,
    root: 'ui-loading-region',
  },
  MediaViewer: {
    element: (ref) => (
      <MediaViewer
        ref={ref}
        items={[{ id: 'pear', src: '/pear.png', name: 'Pear', type: 'image/png' }]}
        isOpen
      />
    ),
    root: 'ui-dialog',
  },
  MessageComposerAttachButton: {
    element: (ref) => inComposer(<MessageComposerAttachButton ref={ref} />),
    root: 'ui-message-composer__attach',
  },
  MessageComposerEmojiButton: {
    element: (ref) => inComposer(<MessageComposerEmojiButton ref={ref} />),
    root: 'ui-message-composer__emoji',
  },
  MessageComposerMenuButton: {
    element: (ref) => inComposer(<MessageComposerMenuButton ref={ref} sections={[]} />),
    root: 'ui-message-composer__menu-button',
  },
  MessageComposerSelect: {
    element: (ref) =>
      inComposer(
        <MessageComposerSelect
          ref={ref}
          label="Approval"
          options={[{ id: 'ask', label: 'Ask', icon: PlusGlyph }]}
        />,
      ),
    root: 'ui-message-composer__select',
  },
  MessageComposerSendButton: {
    element: (ref) => (
      <MessageComposer aria-label="Message" endControls={<MessageComposerSendButton ref={ref} />} />
    ),
    root: 'ui-message-composer__action',
  },
  MessageComposerToggle: {
    element: (ref) => inComposer(<MessageComposerToggle ref={ref} label="Plan" icon={PlusGlyph} />),
    root: 'ui-message-composer__toggle',
  },
  ToolbarRowGroup: {
    element: (ref) => (
      <ToolbarRow aria-label="Format">
        <ToolbarRowGroup ref={ref} aria-label="Text">
          <Button>Bold</Button>
        </ToolbarRowGroup>
      </ToolbarRow>
    ),
    root: 'ui-toolbar-row__group',
  },
  ToolbarRowSeparator: {
    element: (ref) => (
      <ToolbarRow aria-label="Format">
        <Button>Bold</Button>
        <ToolbarRowSeparator ref={ref} />
        <Button>Undo</Button>
      </ToolbarRow>
    ),
    root: 'ui-toolbar-row__separator',
  },
} satisfies Record<string, RootRefCase>;

const anchor = { current: null as Element | null };

/** Navigation, property panels, records, editors' parts and the remaining content. */
const restCases = {
  AvatarButton: {
    element: (ref) => <Avatar ref={ref} name="Ana Lima" onPress={() => {}} />,
    root: 'ui-avatar',
  },
  ImageHotspots: {
    element: (ref) => (
      <ImageHotspots
        ref={ref}
        aria-label="Panel"
        src="/panel.png"
        alt="Panel"
        width={400}
        height={200}
        hotspots={[]}
      />
    ),
    root: 'ui-image-hotspots',
  },
  CardGrid: {
    element: (ref) => (
      <CardGrid ref={ref} aria-label="Cards">
        <CardGridItem id="tea" textValue="Tea">
          <Card title="Tea">Green</Card>
        </CardGridItem>
      </CardGrid>
    ),
    root: 'ui-card-grid',
  },
  CompletionList: {
    element: (ref) => (
      <>
        <input aria-label="Query" ref={(node) => void (anchor.current = node)} />
        <CompletionList
          ref={ref}
          aria-label="Suggestions"
          isOpen
          anchorRef={anchor}
          items={[{ id: 'apple', label: 'Apple' }]}
          activeKey={null}
          onAction={() => {}}
        />
      </>
    ),
    root: 'ui-completion-list',
  },
  FormatToolbar: {
    element: (ref) => <RichTextEditor label="Notes" toolbar={<FormatToolbar ref={ref} />} />,
    root: 'ui-format-toolbar',
  },
  InsertMenuButton: {
    element: (ref) => (
      <RichTextEditor label="Notes" toolbar={<InsertMenuButton ref={ref} items={[]} />} />
    ),
    root: 'ui-insert-menu-button',
  },
  NavigationMenu: {
    element: (ref) => (
      <NavigationMenu ref={ref} aria-label="Site">
        <NavigationMenuLink href="/">Home</NavigationMenuLink>
      </NavigationMenu>
    ),
    root: 'ui-navigation-menu',
  },
  NavigationMenuItem: {
    element: (ref) => (
      <NavigationMenu aria-label="Site">
        <NavigationMenuItem ref={ref} id="fruit" label="Fruit">
          <NavigationMenuLink href="/fruit">Fruit</NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenu>
    ),
    root: 'ui-navigation-menu__item',
  },
  NavigationMenuLink: {
    element: (ref) => (
      <NavigationMenu aria-label="Site">
        <NavigationMenuLink ref={ref} href="/">
          Home
        </NavigationMenuLink>
      </NavigationMenu>
    ),
    root: 'ui-navigation-menu__link',
  },
  NavigationRailGroup: {
    element: (ref) => (
      <NavigationRail aria-label="Main">
        <NavigationRailGroup ref={ref} label="Fields">
          <NavigationRailItem label="North" href="/north" />
        </NavigationRailGroup>
      </NavigationRail>
    ),
    root: 'ui-navigation-rail__item',
  },
  NavigationRailItem: {
    element: (ref) => (
      <NavigationRail aria-label="Main">
        <NavigationRailItem ref={ref} label="Plan" href="/plan" />
      </NavigationRail>
    ),
    root: 'ui-navigation-rail__item',
  },
  NavigationRailSection: {
    element: (ref) => (
      <NavigationRail aria-label="Main">
        <NavigationRailSection ref={ref} title="Pinned">
          <NavigationRailItem label="Plan" href="/plan" />
        </NavigationRailSection>
      </NavigationRail>
    ),
    root: 'ui-navigation-rail__section',
  },
  Meter: {
    element: (ref) => <Meter ref={ref} aria-label="Storage" value={40} />,
    root: 'ui-meter',
  },
  PortalHost: { element: (ref) => <PortalHost ref={ref}>Body</PortalHost>, root: 'ui-portal-host' },
  ProblemList: { element: (ref) => <ProblemList ref={ref} />, root: 'ui-problem-list' },
  PropertyCard: {
    element: (ref) => (
      <PropertyCard ref={ref} title="Body">
        <PropertyRow label="Value">1.5</PropertyRow>
      </PropertyCard>
    ),
    root: 'ui-property-card',
  },
  PropertyGroup: {
    element: (ref) => (
      <PropertyGroup ref={ref} title="Paper">
        <PropertyRow label="Size">A4</PropertyRow>
      </PropertyGroup>
    ),
    root: 'ui-property-group',
  },
  PropertyIconGroup: {
    element: (ref) => (
      <PropertyIconGroup ref={ref} aria-label="Tools">
        <button type="button">A</button>
      </PropertyIconGroup>
    ),
    root: 'ui-property-icon-group',
  },
  PropertyPanel: {
    element: (ref) => (
      <PropertyPanel ref={ref} aria-label="Inspector">
        <PropertyRow label="Width">10</PropertyRow>
      </PropertyPanel>
    ),
    root: 'ui-property-panel',
  },
  PropertyRow: {
    element: (ref) => (
      <PropertyRow ref={ref} label="Width">
        10
      </PropertyRow>
    ),
    root: 'ui-property-row',
  },
  PropertySection: {
    element: (ref) => (
      <PropertySection ref={ref} title="Page setup">
        <PropertyRow label="Size">A4</PropertyRow>
      </PropertySection>
    ),
    root: 'ui-property-section',
  },
  PropertyStrip: {
    element: (ref) => (
      <PropertyStrip ref={ref}>
        <PropertyStripCell letter="B" label="Before">
          <input aria-label="Space before" />
        </PropertyStripCell>
      </PropertyStrip>
    ),
    root: 'ui-property-strip',
  },
  PropertyStripCell: {
    element: (ref) => (
      <PropertyStrip>
        <PropertyStripCell ref={ref} letter="B" label="Before">
          <input aria-label="Space before" />
        </PropertyStripCell>
      </PropertyStrip>
    ),
    root: 'ui-property-strip-cell',
  },
  StepListEditor: {
    element: (ref) => (
      <StepListEditor ref={ref} columns={[{ id: 'step', label: 'Step' }]} defaultValue={[]} />
    ),
    root: 'ui-step-list-editor',
  },
  TransferList: {
    element: (ref) => (
      <TransferList ref={ref} aria-label="Cities" items={[{ id: 'oslo', label: 'Oslo' }]} />
    ),
    root: 'ui-transfer-list',
  },
  ZoomControl: {
    element: (ref) => <ZoomControl ref={ref} levels={[50, 100]} defaultValue={100} />,
    root: 'ui-zoom-control',
  },
} satisfies Record<string, RootRefCase>;

describe('root refs', () => {
  beforeEach(() => {
    // jsdom has neither; a drawer watches its snap points and the reduced-motion setting.
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
    stubMedia();
  });

  it.each(Object.entries({ ...cases, ...fieldCases, ...inputCases, ...panelCases, ...restCases }))(
    'UIC-COMPOSITION-2.5 %s forwards ref to its root',
    async (_name, { element, root }) => {
      const received: Element[] = [];
      render(
        element((node) => {
          if (node) received.push(node);
        }),
      );
      // Some roots, such as a completion list's, show a frame after they mount.
      const outermost = await waitFor(() => requireDefined(document.querySelector(`.${root}`)));
      expect(received.at(-1)).toBe(outermost);
    },
  );
});
