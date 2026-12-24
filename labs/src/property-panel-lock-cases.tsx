// Property Panel cases: the composites a locked panel holds, which edit a value through rows, tags
// and buttons of their own, and one an explicit `isReadOnly={false}` keeps usable.

import { useState } from 'react';
import { CharacterGrid } from '../../src/components/character-grid/character-grid.js';
import { CommentComposer } from '../../src/components/comment-composer/comment-composer.js';
import {
  ConditionBuilder,
  type ConditionGroup,
} from '../../src/components/condition-builder/condition-builder.js';
import { FileUpload } from '../../src/components/file-upload/file-upload.js';
import { FilterBar, type FilterField } from '../../src/components/filter-bar/filter-bar.js';
import { InlineTextField } from '../../src/components/inline-text-field/inline-text-field.js';
import { MessageComposer } from '../../src/components/message-composer/message-composer.js';
import {
  PropertyPanel,
  PropertySection,
} from '../../src/components/property-panel/property-panel.js';
import { StepListEditor } from '../../src/components/step-list-editor/step-list-editor.js';
import { Tag, TagGroup } from '../../src/components/tag-group/tag-group.js';
import { TransferList } from '../../src/components/transfer-list/transfer-list.js';
import { LabSection, StateMatrix } from './chrome/index.js';
import { LabOutput } from './lab-output.js';

const fields: readonly FilterField[] = [{ id: 'name', label: 'Name', type: 'text' }];
const condition = { field: 'name', operator: 'contains', value: 'pear' } as const;
const rules: ConditionGroup = {
  type: 'group',
  id: 'root',
  combinator: 'and',
  rules: [
    { type: 'rule', id: 'one', ...condition },
    { type: 'rule', id: 'two', ...condition, value: 'plum' },
  ],
};
const fruit = [
  { id: 'fig', label: 'Fig' },
  { id: 'pear', label: 'Pear' },
  { id: 'plum', label: 'Plum' },
];
const symbols = [
  {
    id: 'math',
    label: 'Math',
    characters: [
      { char: '±', name: 'Plus-minus sign' },
      { char: '×', name: 'Multiplication sign' },
    ],
  },
];

const locks = ['none', 'disabled', 'read-only'] as const;

function LockedComposites({ lock }: { lock: (typeof locks)[number] }) {
  const [edits, setEdits] = useState(0);
  const report = () => setEdits((count) => count + 1);
  return (
    <div data-lab-column="520" style={{ width: 520 }}>
      <LabOutput name="edits">{edits}</LabOutput>
      <PropertyPanel
        aria-label={`Composites ${lock}`}
        isDisabled={lock === 'disabled'}
        isReadOnly={lock === 'read-only'}
      >
        <PropertySection title="Lists">
          <TransferList
            aria-label={`Fruit ${lock}`}
            items={fruit}
            defaultValue={['plum']}
            allowsReordering
            onChange={report}
          />
          <TagGroup aria-label={`Tags ${lock}`} onRemove={report}>
            <Tag id="red">Red</Tag>
            <Tag id="blue">Blue</Tag>
          </TagGroup>
          <StepListEditor
            aria-label={`Steps ${lock}`}
            columns={[{ id: 'action', label: 'Action' }]}
            defaultValue={[
              { id: 'a', values: { action: 'Open the box' } },
              { id: 'b', values: { action: 'Close the box' } },
            ]}
            onChange={report}
          />
        </PropertySection>
        <PropertySection title="Conditions">
          <FilterBar
            aria-label={`Filters ${lock}`}
            fields={fields}
            defaultValue={[condition]}
            onChange={report}
          />
          <ConditionBuilder
            aria-label={`Rules ${lock}`}
            fields={fields}
            defaultValue={rules}
            onChange={report}
          />
        </PropertySection>
        <PropertySection title="Text and files">
          <InlineTextField aria-label={`Caption ${lock}`} value="A pear" onCommit={report} />
          <FileUpload
            label="Attach"
            filesLabel={`Files ${lock}`}
            files={[{ id: 'notes', name: 'notes.txt' }]}
            onSelect={report}
            onRemove={report}
          />
          <CommentComposer label={`Comment ${lock}`} defaultValue="Looks ripe" onSubmit={report} />
          <MessageComposer
            aria-label={`Message ${lock}`}
            defaultValue="Looks ripe"
            onSubmit={report}
          />
          <CharacterGrid aria-label={`Symbols ${lock}`} categories={symbols} onSelect={report} />
        </PropertySection>
      </PropertyPanel>
    </div>
  );
}

export function PropertyPanelLockCases() {
  return (
    <div data-lab-family="property-panel-lock-cases">
      <LabSection
        title="Composites in a locked panel"
        description="A disabled panel disables the composites too; a read-only one keeps their content readable, with no way to edit it. Edits counts what they report."
      >
        <StateMatrix
          axes={{ composites: locks }}
          render={({ composites }) => <LockedComposites lock={composites} />}
        />
      </LabSection>
      <LabSection
        title="A filter of a read-only panel"
        description="isReadOnly={false} keeps a filter bar that only changes what is shown usable in a read-only panel."
      >
        <div data-lab-demo="usable-filter" style={{ width: 520 }}>
          <PropertyPanel aria-label="Usable filter" isReadOnly>
            <FilterBar
              aria-label="Shown items"
              fields={fields}
              defaultValue={[condition]}
              isReadOnly={false}
            />
          </PropertyPanel>
        </div>
      </LabSection>
    </div>
  );
}
