import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { elementOf } from '../../../test/elements.js';
import { FileField, type FileFieldItem } from '../file-field/file-field.js';
import { FileUpload } from '../file-upload/file-upload.js';
import { PropertyPanel } from '../property-panel/property-panel.js';
import { Wizard, type WizardStep } from './wizard.js';

const action = (name: string) => screen.getByRole('button', { name });
const checked = (content: ReactNode, validate: WizardStep['validate']): WizardStep[] => [
  { id: 'files', label: 'Files', content, validate },
  { id: 'summary', label: 'Summary', content: null },
];

const report = new File(['x'], 'report.txt', { type: 'text/plain' });
const chooser = () => elementOf(document.querySelector('input[type="file"]'), 'HTMLInputElement');

describe('Wizard step with files', () => {
  it('UIC-WIZARD-2.2 UIC-FILE-UPLOAD-1.8 keeps an upload in place and its file waiting while the check runs', async () => {
    const user = userEvent.setup();
    const stepCheck = deferred<boolean | string>();
    const fileCheck = deferred<string | null>();
    const onSelect = vi.fn();
    const onReject = vi.fn();
    const content = (
      <FileUpload
        label="Add files"
        allowsMultiple
        files={[{ id: 'x', name: 'x.txt' }]}
        validateFile={() => fileCheck.promise}
        onSelect={onSelect}
        onReject={onReject}
        onRemove={() => {}}
      />
    );
    render(<Wizard steps={checked(content, () => stepCheck.promise)} />);
    await user.upload(chooser(), report);
    await user.click(action('Next'));
    expect(action('Add files')).toBeDisabled();
    expect(action('Remove x.txt')).toBeDisabled();
    expect(document.querySelector('.ui-file-upload')).not.toHaveAttribute('data-readonly');
    // Chosen in a dialog that was open before the check: it waits behind the first.
    await user.upload(chooser(), new File(['y'], 'late.txt', { type: 'text/plain' }));
    await act(async () => fileCheck.resolve(null));
    expect(onSelect).not.toHaveBeenCalled();
    await act(async () => stepCheck.resolve('Not yet'));
    expect(screen.getByText('Not yet')).toBeInTheDocument();
    expect(action('Add files')).toBeEnabled();
    expect(action('Remove x.txt')).toBeEnabled();
    expect(onSelect.mock.calls).toEqual([
      [[report]],
      [[expect.objectContaining({ name: 'late.txt' })]],
    ]);
    expect(onReject).not.toHaveBeenCalled();
  });

  it('UIC-WIZARD-2.2 UIC-FILE-UPLOAD-1.8 keeps the rows of a changed file field and a read-only panel as they are', async () => {
    const user = userEvent.setup();
    const check = deferred<boolean>();
    const plan: FileFieldItem = { id: 'plan', name: 'plan.txt' };
    const content = (
      <>
        <FileField
          label="Papers"
          allowsMultiple
          value={[{ id: 'map', name: 'map.txt' }]}
          committedValue={[plan]}
          onSelect={() => {}}
        />
        <PropertyPanel aria-label="Record" isReadOnly>
          <FileUpload
            label="Add record"
            files={[{ id: 'old', name: 'old.txt' }]}
            onRemove={() => {}}
            onSelect={() => {}}
          />
        </PropertyPanel>
      </>
    );
    render(<Wizard steps={checked(content, () => check.promise)} />);
    const removed = screen.getByText('plan.txt');
    await user.click(action('Next'));
    expect(action('Next')).toHaveAttribute('data-pending', 'true');
    expect(removed).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add files/ })).toBeDisabled();
    expect(action('Remove map.txt')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Remove old.txt' })).not.toBeInTheDocument();
    await act(async () => check.resolve(false));
    expect(action('Remove map.txt')).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Add record' })).not.toBeInTheDocument();
  });
});
