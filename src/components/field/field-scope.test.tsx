import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { type UserEvent, userEvent } from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { CharacterGrid } from '../character-grid/character-grid.js';
import { CommentComposer } from '../comment-composer/comment-composer.js';
import { ConditionBuilder, type ConditionGroup } from '../condition-builder/condition-builder.js';
import { FileUpload } from '../file-upload/file-upload.js';
import { FilterBar, type FilterCondition, type FilterField } from '../filter-bar/filter-bar.js';
import { FormLayoutDesigner } from '../form-layout/form-layout-designer.js';
import { InlineTextField } from '../inline-text-field/inline-text-field.js';
import { MessageComposer } from '../message-composer/message-composer.js';
import { RichMessageComposer } from '../message-composer/rich/rich-message-composer.js';
import { PropertyPanel } from '../property-panel/property-panel.js';
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from '../questionnaire/questionnaire.js';
import { StepListEditor } from '../step-list-editor/step-list-editor.js';
import { Tag, TagGroup } from '../tag-group/tag-group.js';
import { TransferList } from '../transfer-list/transfer-list.js';
import { Fieldset } from './fieldset.js';

const filters: readonly FilterField[] = [{ id: 'name', label: 'Name', type: 'text' }];
const condition: FilterCondition = { field: 'name', operator: 'contains', value: 'a' };
const tree: ConditionGroup = {
  type: 'group',
  id: 'root',
  combinator: 'and',
  rules: [
    { type: 'rule', id: 'one', ...condition },
    { type: 'rule', id: 'two', ...condition },
  ],
};
const steps = [
  { id: 'a', values: { action: 'Open' } },
  { id: 'b', values: { action: 'Close' } },
];
const notes = new File(['x'], 'notes.txt', { type: 'text/plain' });

/** A composite that edits a value, whose every way to report one goes to `onEdit`. */
interface CompositeCase {
  /** Its root hook class, without `ui-`. */
  root: string;
  render: (onEdit: () => void, isReadOnly?: false) => ReactElement;
  /** Edits by the pointer or keys besides pressing its buttons. */
  edit?: (root: HTMLElement, user: UserEvent) => Promise<void>;
  /** The class of what publishes `data-disabled`, when it is not the root. */
  disabledPart?: string;
  /** What a composer publishes in a read-only container: it has no reading state of its own. */
  isComposer?: boolean;
}

async function pressKeysOn(element: HTMLElement, user: UserEvent, keys: string) {
  act(() => element.focus());
  await user.keyboard(keys);
}

function dropFile(target: Element) {
  const dataTransfer = { types: ['Files'], files: [notes], items: [], dropEffect: 'none' };
  fireEvent.dragEnter(target, { dataTransfer });
  fireEvent.drop(target, { dataTransfer });
}

const composites: readonly CompositeCase[] = [
  {
    root: 'transfer-list',
    render: (onEdit, isReadOnly) => (
      <TransferList
        aria-label="Fruit"
        items={[
          { id: 'fig', label: 'Fig' },
          { id: 'plum', label: 'Plum' },
          { id: 'pear', label: 'Pear' },
        ]}
        defaultValue={['plum', 'pear']}
        allowsReordering
        onChange={onEdit}
        isReadOnly={isReadOnly}
      />
    ),
    edit: async (root, user) => {
      const row = within(root).getByRole('row', { name: 'Fig' });
      await user.dblClick(row);
      await pressKeysOn(row, user, '{Enter}');
    },
  },
  {
    root: 'tag-group',
    disabledPart: 'ui-tag-group__tag',
    render: (onEdit, isReadOnly) => (
      <TagGroup
        aria-label="Tags"
        selectionMode="multiple"
        onSelectionChange={onEdit}
        onRemove={onEdit}
        isReadOnly={isReadOnly}
      >
        <Tag id="red">Red</Tag>
      </TagGroup>
    ),
    edit: async (root, user) => {
      const row = within(root).getByRole('row', { name: 'Red' });
      await user.click(row);
      await pressKeysOn(row, user, '{Enter}{Delete}{Backspace}');
      expect(row).not.toHaveAttribute('aria-selected', 'true');
    },
  },
  {
    root: 'filter-bar',
    render: (onEdit, isReadOnly) => (
      <FilterBar
        fields={filters}
        defaultValue={[condition, { ...condition, field: 'gone' }]}
        onChange={onEdit}
        isReadOnly={isReadOnly}
      />
    ),
  },
  {
    root: 'condition-builder',
    render: (onEdit, isReadOnly) => (
      <ConditionBuilder
        fields={filters}
        defaultValue={tree}
        onChange={onEdit}
        isReadOnly={isReadOnly}
      />
    ),
    edit: async (root, user) => {
      const [first] = within(root).getAllByRole('button', { name: 'Actions' });
      await pressKeysOn(htmlElement(first), user, '{Alt>}{ArrowDown}{/Alt}');
      await user.type(within(root).getAllByRole('textbox')[0] ?? root, 'x');
    },
  },
  {
    root: 'file-upload',
    render: (onEdit, isReadOnly) => (
      <FileUpload
        label="Attach"
        variant="dropzone"
        files={[{ id: 'notes', name: 'notes.txt' }]}
        onSelect={onEdit}
        onRemove={onEdit}
        isReadOnly={isReadOnly}
      />
    ),
  },
  {
    root: 'step-list-editor',
    render: (onEdit, isReadOnly) => (
      <StepListEditor
        aria-label="Steps"
        columns={[{ id: 'action', label: 'Action' }]}
        defaultValue={steps}
        onChange={onEdit}
        isReadOnly={isReadOnly}
      />
    ),
    edit: (root, user) =>
      user.type(within(root).getAllByRole('textbox', { name: 'Action' })[0] ?? root, 'x'),
  },
  {
    root: 'inline-text-field',
    render: (onEdit, isReadOnly) => (
      <InlineTextField
        aria-label="Caption"
        value="Pear"
        onCommit={onEdit}
        isReadOnly={isReadOnly}
      />
    ),
    edit: async (root, user) => {
      await user.type(root, 'x{Enter}');
      await user.tab();
      expect(root).toHaveValue('Pear');
    },
  },
  {
    root: 'message-composer',
    isComposer: true,
    render: (onEdit) => (
      <MessageComposer
        aria-label="Message"
        defaultValue="abc"
        onChange={onEdit}
        onSubmit={onEdit}
        onAttach={onEdit}
      />
    ),
    edit: async (root, user) => {
      await user.type(within(root).getByRole('textbox'), 'x{Enter}');
      dropFile(root);
    },
  },
  {
    root: 'message-composer',
    isComposer: true,
    render: (onEdit) => (
      <RichMessageComposer
        aria-label="Rich message"
        defaultValue={{ text: 'abc', tokens: [] }}
        onChange={onEdit}
        onSubmit={onEdit}
        onAttach={onEdit}
      />
    ),
    edit: (root) => Promise.resolve(dropFile(root)),
  },
  {
    root: 'comment-composer',
    isComposer: true,
    render: (onEdit) => (
      <CommentComposer defaultValue="abc" onChange={onEdit} onSubmit={onEdit} onCancel={onEdit} />
    ),
    edit: async (root, user) => {
      await user.type(within(root).getByRole('textbox'), 'x{Control>}{Enter}{/Control}{Escape}');
      expect(within(root).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    },
  },
  {
    root: 'character-grid',
    render: (onEdit) => (
      <CharacterGrid
        categories={[
          { id: 'math', label: 'Math', characters: [{ char: '±', name: 'Plus-minus sign' }] },
        ]}
        onSelect={onEdit}
      />
    ),
    edit: async (root, user) => {
      const cell = within(root).getByRole('row', { name: 'Plus-minus sign' });
      await user.click(cell);
      await pressKeysOn(cell, user, '{Enter}');
      await user.type(within(root).getByRole('searchbox'), '{Enter}');
    },
  },
  {
    root: 'form-layout-designer',
    render: (onEdit, isReadOnly) => (
      <FormLayoutDesigner
        defaultValue={[
          { id: 'name', type: 'text', label: 'Name' },
          { id: 'city', type: 'text', label: 'City' },
        ]}
        types={{ text: { label: 'Text' } }}
        palette={[
          { id: 'text', label: 'Text', type: 'text', create: () => ({ id: 'new', type: 'text' }) },
        ]}
        onChange={onEdit}
        isReadOnly={isReadOnly}
      />
    ),
    edit: async (root, user) => {
      const node = within(root).getByRole('group', { name: 'Name' });
      await pressKeysOn(node, user, '{Alt>}{ArrowDown}{/Alt}{Delete}');
    },
  },
  {
    root: 'questionnaire',
    render: (onEdit, isReadOnly) => (
      <Questionnaire aria-label="Trip" onSubmit={onEdit} isReadOnly={isReadOnly}>
        <QuestionnaireItem name="crossing">
          <QuestionnaireTitle>Which crossing?</QuestionnaireTitle>
          <QuestionnaireChoices onChange={onEdit}>
            <QuestionnaireChoice value="ferry">Ferry</QuestionnaireChoice>
          </QuestionnaireChoices>
        </QuestionnaireItem>
        <QuestionnaireItem name="note">
          <QuestionnaireTitle>Note</QuestionnaireTitle>
          <QuestionnaireInput onChange={onEdit} />
        </QuestionnaireItem>
        <QuestionnaireActions>
          <QuestionnaireSubmit />
        </QuestionnaireActions>
      </Questionnaire>
    ),
    edit: async (root, user) => {
      await user.click(within(root).getByText('Ferry'));
      await user.type(within(root).getByRole('textbox'), 'a{Enter}');
    },
  },
];

const containers = [
  {
    container: 'a disabled fieldset',
    lock: 'disabled',
    wrap: (children: ReactNode) => <Fieldset isDisabled>{children}</Fieldset>,
  },
  {
    container: 'a disabled property panel',
    lock: 'disabled',
    wrap: (children: ReactNode) => (
      <PropertyPanel aria-label="Panel" isDisabled>
        {children}
      </PropertyPanel>
    ),
  },
  {
    container: 'a read-only property panel',
    lock: 'readonly',
    wrap: (children: ReactNode) => (
      <PropertyPanel aria-label="Panel" isReadOnly>
        {children}
      </PropertyPanel>
    ),
  },
];

/** Presses every button that is drawn; a menu that opens offers its first action. */
async function pressEveryButton(root: HTMLElement, user: UserEvent) {
  for (const button of within(root).queryAllByRole('button')) {
    await user.click(button);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }
}

const lockedCases = containers.flatMap((container) =>
  composites.map((composite) => ({ ...container, ...composite })),
);

describe('the lock a container gives its controls', () => {
  it.each(lockedCases)(
    'UIC-FIELD-10.2 UIC-PROPERTY-PANEL-1.5 locks $root in $container',
    async ({ lock, wrap, root: name, isComposer = false, ...composite }) => {
      const user = userEvent.setup({ pointerEventsCheck: 0 });
      const onEdit = vi.fn();
      const { container } = render(wrap(composite.render(onEdit)));
      const root = htmlElement(container.querySelector(`.ui-${name}`));
      const attribute = isComposer ? 'disabled' : lock;
      const part = lock === 'disabled' ? composite.disabledPart : undefined;
      const locked = part ? container.querySelector(`.${part}`) : root;
      expect(locked).toHaveAttribute(`data-${attribute}`, 'true');
      await pressEveryButton(root, user);
      await composite.edit?.(root, user);
      expect(onEdit).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['filter-bar', 'Clear all'],
    ['transfer-list', 'Move all to Chosen'],
    ['condition-builder', 'Add rule'],
    ['file-upload', 'Remove notes.txt'],
    ['step-list-editor', 'Add step'],
    ['tag-group', 'Remove Red'],
    ['form-layout-designer', 'Text'],
    ['questionnaire', 'Submit'],
  ])(
    'UIC-FIELD-10.2 keeps a %s with isReadOnly={false} usable in a read-only panel',
    async (name, command) => {
      const user = userEvent.setup();
      const onEdit = vi.fn();
      const composite = composites.find(({ root }) => root === name);
      const { container } = render(
        <PropertyPanel aria-label="Panel" isReadOnly>
          {composite?.render(onEdit, false)}
        </PropertyPanel>,
      );
      expect(container.querySelector(`.ui-${name}`)).not.toHaveAttribute('data-readonly');
      for (const input of screen.queryAllByRole('textbox')) {
        expect(input).not.toHaveAttribute('readonly');
      }
      await user.click(screen.getByRole('button', { name: command }));
      expect(onEdit).toHaveBeenCalled();
    },
  );

  it('UIC-TRANSFER-LIST-2.5 filters and reads the rows of a read-only list', async () => {
    const user = userEvent.setup();
    render(
      <TransferList
        aria-label="Fruit"
        items={[
          { id: 'fig', label: 'Fig' },
          { id: 'plum', label: 'Plum' },
        ]}
        isReadOnly
      />,
    );
    const row = screen.getByRole('row', { name: 'Fig' });
    expect(row).not.toHaveAttribute('aria-disabled');
    await user.click(row);
    act(() => row.focus());
    expect(row).toHaveFocus();
    await user.type(screen.getByRole('searchbox', { name: /Available/ }), 'pl');
    expect(screen.queryByRole('row', { name: 'Fig' })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Plum' })).toBeVisible();
  });
});
