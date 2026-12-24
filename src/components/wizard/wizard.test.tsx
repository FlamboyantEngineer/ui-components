import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { elementOf, htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UiProvider } from '../../core/provider.js';
import { Button } from '../button/button.js';
import { Dialog, DialogTrigger } from '../dialog/dialog.js';
import { HeadingLevelContext } from '../section-header/section-header.js';
import { TextField } from '../text-field/text-field.js';
import { Wizard, type WizardProps, type WizardStep } from './wizard.js';

/** A trip planner: a required city, an optional note, then a summary. */
function tripSteps(overrides: Partial<Record<string, Partial<WizardStep>>> = {}): WizardStep[] {
  return [
    {
      id: 'city',
      label: 'City',
      description: 'Where to',
      content: <TextField label="City name" name="city" isRequired />,
      ...overrides.city,
    },
    {
      id: 'note',
      label: 'Note',
      isOptional: true,
      content: <TextField label="Note text" name="note" />,
      ...overrides.note,
    },
    { id: 'summary', label: 'Summary', content: <p>All set.</p>, ...overrides.summary },
  ];
}

function renderWizard(props: Partial<WizardProps> = {}) {
  return render(<Wizard aria-label="Plan a trip" steps={tripSteps()} {...props} />);
}

const action = (name: string) => screen.getByRole('button', { name });
const heading = () => htmlElement(document.querySelector('.ui-wizard__heading'));
const statuses = () =>
  within(screen.getByRole('list', { name: 'Steps' }))
    .getAllByRole('listitem')
    .map((row) => row.getAttribute('data-status'));

/** Fills the required city and goes to the note step. */
async function passCity() {
  await userEvent.type(screen.getByRole('textbox', { name: 'City name' }), 'Lisbon');
  await userEvent.click(action('Next'));
}

function TripModal() {
  const [finished, setFinished] = useState(false);
  return (
    <>
      <DialogTrigger>
        <Button>Plan a trip</Button>
        <Dialog title="Plan a trip">
          {({ close }) => (
            <Wizard
              steps={tripSteps()}
              onCancel={close}
              onFinish={() => {
                setFinished(true);
                close();
              }}
            />
          )}
        </Dialog>
      </DialogTrigger>
      {finished ? <p>Trip booked</p> : null}
    </>
  );
}

const record = (validate: WizardStep['validate'], text: string): WizardStep[] => [
  { id: 'confirm', label: 'Confirm', content: <p>{text}</p>, validate },
];

describe('Wizard', () => {
  it('UIC-WIZARD-2.1 keeps numeric and text step IDs separate when replacing an uncontrolled field', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    render(
      <Wizard
        onCurrentKeyChange={onCurrentKeyChange}
        steps={[
          { id: 1, label: 'First', content: <TextField label="Draft" defaultValue="First" /> },
          { id: '1', label: 'Second', content: <TextField label="Draft" defaultValue="Second" /> },
        ]}
      />,
    );
    await user.type(screen.getByRole('textbox', { name: 'Draft' }), ' edited');
    await user.click(action('Next'));
    expect(onCurrentKeyChange).toHaveBeenCalledWith('1');
    expect(screen.getByRole('textbox', { name: 'Draft' })).toHaveValue('Second');
    await user.click(action('Back'));
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith(1);
    expect(screen.getByRole('textbox', { name: 'Draft' })).toHaveValue('First');
  });

  it('UIC-WIZARD-1.1 renders the steps, the current panel in a form, and the footer', () => {
    const { container } = renderWizard();
    const root = screen.getByRole('group', { name: 'Plan a trip' });
    expect(root).toHaveClass('ui-wizard');
    const steps = within(root).getByRole('list', { name: 'Steps' });
    expect(steps).toHaveClass('ui-steps', 'ui-wizard__steps');
    expect(
      within(steps)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['1City Where to', '2Note Optional', '3Summary']);
    const form = container.querySelector('form');
    expect(form).toHaveClass('ui-form', 'ui-wizard__form');
    const panel = screen.getByRole('group', { name: 'City' });
    expect(panel).toHaveClass('ui-wizard__panel');
    expect(form).toContainElement(panel);
    expect(within(panel).getByRole('textbox', { name: 'City name' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Note text' })).not.toBeInTheDocument();
    expect(form?.querySelector('.ui-wizard__footer')).not.toBeNull();
    expectHooksMatchSpec(container, 'WIZARD', {
      slots: ['steps', 'form', 'panel', 'heading', 'footer', 'action'],
    });
  });

  it('UIC-WIZARD-1.2 sets the heading level', () => {
    const { rerender } = renderWizard();
    expect(screen.getByRole('heading', { name: 'City' }).tagName).toBe('H3');
    rerender(<Wizard steps={tripSteps()} headingLevel={2} />);
    expect(screen.getByRole('heading', { name: 'City' }).tagName).toBe('H2');
    rerender(
      <HeadingLevelContext value={4}>
        <Wizard steps={tripSteps()} />
      </HeadingLevelContext>,
    );
    expect(screen.getByRole('heading', { name: 'City' }).tagName).toBe('H5');
  });

  it('UIC-WIZARD-1.3 offers no progression until there is a step', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const { rerender } = render(<Wizard steps={[]} onCancel={onCancel} />);
    expect(screen.queryByRole('button', { name: 'Finish' })).not.toBeInTheDocument();
    await user.click(action('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);

    rerender(<Wizard steps={tripSteps()} />);
    expect(action('Next')).toBeEnabled();
    rerender(<Wizard steps={[]} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('UIC-WIZARD-1.3 shows the buttons each step allows', async () => {
    const onCancel = vi.fn();
    const { container } = renderWizard({ onCancel, finishLabel: 'Book trip' });
    const names = () =>
      Array.from(container.querySelectorAll('.ui-wizard__action')).map((button) => [
        button.getAttribute('data-action'),
        button.textContent,
      ]);
    expect(names()).toEqual([
      ['cancel', 'Cancel'],
      ['next', 'Next'],
    ]);
    expect(action('Next')).toHaveAttribute('type', 'submit');
    await userEvent.click(action('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await passCity();
    expect(names()).toEqual([
      ['cancel', 'Cancel'],
      ['back', 'Back'],
      ['skip', 'Skip'],
      ['next', 'Next'],
    ]);
    await userEvent.click(action('Next'));
    expect(names()).toEqual([
      ['cancel', 'Cancel'],
      ['back', 'Back'],
      ['finish', 'Book trip'],
    ]);
    expectHooksMatchSpec(container, 'WIZARD');
  });

  it('UIC-WIZARD-1.3 reads its labels from the provider', () => {
    render(
      <UiProvider messages={{ finish: 'Done' }}>
        <Wizard steps={tripSteps().slice(2)} />
      </UiProvider>,
    );
    expect(action('Done')).toHaveAttribute('data-action', 'finish');
  });

  it('UIC-WIZARD-1.4 publishes the orientation on the root and the steps', () => {
    const { container, rerender } = renderWizard();
    const root = container.querySelector('.ui-wizard');
    expect(root).toHaveAttribute('data-orientation', 'horizontal');
    rerender(<Wizard steps={tripSteps()} orientation="vertical" />);
    expect(root).toHaveAttribute('data-orientation', 'vertical');
    expect(container.querySelector('.ui-steps')).toHaveAttribute('data-orientation', 'vertical');
  });

  it('UIC-WIZARD-1.5 forwards id, class names and caller attributes', () => {
    const { container } = render(
      <>
        <h2 id="title">Trip</h2>
        <Wizard
          steps={tripSteps()}
          id="trip"
          className="host"
          aria-labelledby="title"
          data-orientation="caller"
          data-test="wizard"
        />
      </>,
    );
    const root = screen.getByRole('group', { name: 'Trip' });
    expect(root).toHaveAttribute('id', 'trip');
    expect(root).toHaveClass('ui-wizard', 'host');
    expect(root).toHaveAttribute('data-test', 'wizard');
    expect(root).toHaveAttribute('data-orientation', 'horizontal');
    expectHooksMatchSpec(container, 'WIZARD', { callerAttributes: ['data-test'] });
  });

  it('UIC-WIZARD-2.1 follows a controlled step and reports every move', async () => {
    const onCurrentKeyChange = vi.fn();
    const { rerender } = renderWizard({ currentKey: 'note', onCurrentKeyChange });
    expect(screen.getByRole('heading', { name: 'Note' })).toBeInTheDocument();
    expect(statuses()).toEqual(['complete', 'current', 'upcoming']);
    await userEvent.click(action('Next'));
    expect(onCurrentKeyChange).toHaveBeenCalledWith('summary');
    expect(screen.getByRole('heading', { name: 'Note' })).toBeInTheDocument();
    rerender(
      <Wizard steps={tripSteps()} currentKey="summary" onCurrentKeyChange={onCurrentKeyChange} />,
    );
    expect(statuses()).toEqual(['complete', 'complete', 'current']);
  });

  it('UIC-WIZARD-2.1 starts at the default step, uncontrolled', () => {
    renderWizard({ defaultCurrentKey: 'summary' });
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
  });

  it('UIC-WIZARD-2.1 keeps the first step shown by id when steps arrive, are added or reordered', async () => {
    const onCurrentKeyChange = vi.fn();
    const all = [...tripSteps(), { id: 'extra', label: 'Extra', content: <p>More.</p> }];
    const draw = (ids: string[]) => (
      <Wizard
        aria-label="Plan a trip"
        steps={all
          .filter((step) => ids.includes(String(step.id)))
          .sort((a, b) => ids.indexOf(String(a.id)) - ids.indexOf(String(b.id)))}
        onCurrentKeyChange={onCurrentKeyChange}
      />
    );
    const { rerender } = render(draw([]));
    rerender(draw(['city', 'note', 'summary']));
    const field = screen.getByRole('textbox', { name: 'City name' });
    await userEvent.type(field, 'Lis');
    rerender(draw(['extra', 'note', 'city', 'summary']));
    expect(screen.getByRole('heading', { name: 'City' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'City name' })).toBe(field);
    expect(field).toHaveValue('Lis');
    expect(onCurrentKeyChange).not.toHaveBeenCalled();
    // Only when the shown step goes does the first step take its place.
    rerender(draw(['extra', 'note', 'summary']));
    expect(screen.getByRole('heading', { name: 'Extra' })).toBeInTheDocument();
    expect(onCurrentKeyChange).not.toHaveBeenCalled();
  });

  it('UIC-WIZARD-2.2 checks the fields before moving on', async () => {
    const onCurrentKeyChange = vi.fn();
    renderWizard({ onCurrentKeyChange });
    await userEvent.click(action('Next'));
    const city = screen.getByRole('textbox', { name: 'City name' });
    expect(city).toHaveFocus();
    expect(city).toHaveAttribute('aria-invalid', 'true');
    expect(onCurrentKeyChange).not.toHaveBeenCalled();
    await userEvent.type(city, 'Lisbon{Enter}');
    expect(onCurrentKeyChange).toHaveBeenCalledWith('note');
    expect(screen.getByRole('heading', { name: 'Note' })).toBeInTheDocument();
  });

  it('UIC-WIZARD-2.2 UIC-WIZARD-2.3 stays on a step whose check fails, with its message', async () => {
    const validate = vi.fn<() => boolean | string>().mockReturnValueOnce(false);
    validate.mockReturnValueOnce('Pick a city we fly to.').mockReturnValue(true);
    const { container } = render(<Wizard steps={tripSteps({ city: { validate } })} />);
    await userEvent.type(screen.getByRole('textbox', { name: 'City name' }), 'Atlantis');
    await userEvent.click(action('Next'));
    expect(validate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'City' })).toBeInTheDocument();
    expect(statuses()[0]).toBe('error');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(action('Next'));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Pick a city we fly to.');
    expect(alert.parentElement).toHaveClass('ui-inline-error', 'ui-wizard__error');
    expectHooksMatchSpec(container, 'WIZARD', { slots: ['error'] });
    await userEvent.click(action('Next'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Note' })).toBeInTheDocument();
    expect(statuses()).toEqual(['complete', 'current', 'upcoming']);
  });

  it('UIC-WIZARD-2.3 keeps a failure on the step and workflow whose check produced it', async () => {
    const user = userEvent.setup();
    const steps = tripSteps({ note: { validate: () => 'Note is invalid' } });
    const { rerender } = render(<Wizard steps={steps} currentKey="note" />);
    await user.click(action('Next'));
    expect(screen.getByRole('alert')).toHaveTextContent('Note is invalid');
    expect(statuses()).toEqual(['complete', 'error', 'upcoming']);
    rerender(<Wizard steps={steps} currentKey="summary" />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(statuses()).toEqual(['complete', 'complete', 'current']);
    rerender(<Wizard steps={steps} currentKey="note" />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(statuses()[1]).toBe('current');
    await user.click(action('Next'));
    expect(screen.getByRole('alert')).toHaveTextContent('Note is invalid');
    const replacement: WizardStep[] = [
      { id: 'flight', label: 'Flight', content: <p>Choose a flight.</p> },
      { id: 'hotel', label: 'Hotel', content: <p>Choose a hotel.</p> },
    ];
    rerender(<Wizard steps={replacement} currentKey="note" />);
    expect(screen.getByRole('heading', { name: 'Flight' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(statuses()).toEqual(['current', 'upcoming']);
  });

  it('UIC-WIZARD-2.3 drops a failure without a message when the host removes its step', async () => {
    const user = userEvent.setup();
    const steps = tripSteps({ note: { validate: () => false } });
    const { rerender } = render(<Wizard steps={steps} currentKey="note" />);
    await user.click(action('Next'));
    expect(statuses()[1]).toBe('error');
    rerender(<Wizard steps={steps.filter((step) => step.id !== 'note')} currentKey="note" />);
    expect(screen.getByRole('heading', { name: 'City' })).toBeInTheDocument();
    expect(statuses()).toEqual(['current', 'upcoming']);
  });

  it('UIC-WIZARD-2.2 keeps Next pending while an asynchronous check runs', async () => {
    let settle!: (value: boolean) => void;
    const validate = () =>
      new Promise<boolean>((resolve) => {
        settle = resolve;
      });
    const onCurrentKeyChange = vi.fn();
    const { container } = render(
      <Wizard
        steps={tripSteps({ note: { validate } })}
        defaultCurrentKey="note"
        onCurrentKeyChange={onCurrentKeyChange}
      />,
    );
    await userEvent.click(action('Next'));
    expect(action('Next')).toHaveAttribute('data-pending', 'true');
    expect(container.querySelector('.ui-wizard')).toHaveAttribute('data-pending', 'true');
    expect(action('Back')).toBeDisabled();
    expect(action('Skip')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'City Completed Where to' })).toBeDisabled();
    expectHooksMatchSpec(container, 'WIZARD');
    await userEvent.click(action('Next'));
    await act(async () => settle(true));
    expect(onCurrentKeyChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(container.querySelector('.ui-wizard')).not.toHaveAttribute('data-pending');
  });

  it('UIC-WIZARD-2.2 refuses edits of the step while its check runs', async () => {
    const user = userEvent.setup();
    let settle!: (value: boolean | string) => void;
    const validate = () =>
      new Promise<boolean | string>((resolve) => {
        settle = resolve;
      });
    render(<Wizard steps={tripSteps({ city: { validate } })} />);
    const city = screen.getByRole('textbox', { name: 'City name' });
    await user.type(city, 'Lisbon{Enter}');
    await user.keyboard('zz');
    expect(city).toHaveValue('Lisbon');
    expect(city).toHaveFocus();
    expect(city).toHaveAttribute('readonly');
    await act(async () => settle('Pick another city.'));
    await user.keyboard('!');
    expect(city).toHaveValue('Lisbon!');
  });

  it('UIC-WIZARD-2.2 finishes once the last step passes', async () => {
    let settle!: () => void;
    const onFinish = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          settle = resolve;
        }),
    );
    renderWizard({ defaultCurrentKey: 'summary', onFinish });
    await userEvent.click(action('Finish'));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(action('Finish')).toHaveAttribute('data-pending', 'true');
    await act(async () => settle());
    expect(action('Finish')).not.toHaveAttribute('data-pending');
  });

  it('UIC-WIZARD-2.7 settles every step and disables Finish once the finish succeeds', async () => {
    let settle!: () => void;
    const onFinish = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          settle = resolve;
        }),
    );
    const { container } = render(<Wizard steps={tripSteps()} onFinish={onFinish} />);
    await passCity();
    await userEvent.click(action('Skip'));
    await userEvent.click(action('Finish'));
    expect(statuses()).toEqual(['complete', 'skipped', 'current']);
    expect(container.firstElementChild).not.toHaveAttribute('data-finished');
    await act(async () => settle());
    expect(statuses()).toEqual(['complete', 'skipped', 'complete']);
    expect(document.querySelector('[aria-current]')).toBeNull();
    expect(container.firstElementChild).toHaveAttribute('data-finished', 'true');
    expect(action('Finish')).toBeDisabled();
    act(() =>
      elementOf(document.querySelector('.ui-wizard__form'), 'HTMLFormElement').requestSubmit(),
    );
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('UIC-WIZARD-2.7 finishes after a synchronous finish, but not after a failed one', async () => {
    const onFinish = vi.fn().mockRejectedValueOnce(new Error('The booking failed.'));
    onFinish.mockReturnValueOnce(undefined);
    const { container } = renderWizard({ defaultCurrentKey: 'summary', onFinish });
    await userEvent.click(action('Finish'));
    expect(await screen.findByRole('alert')).toHaveTextContent('The booking failed.');
    expect(container.firstElementChild).not.toHaveAttribute('data-finished');
    expect(action('Finish')).toBeEnabled();
    await userEvent.click(action('Finish'));
    expect(statuses()).toEqual(['complete', 'complete', 'complete']);
    expect(container.firstElementChild).toHaveAttribute('data-finished', 'true');
  });

  it('UIC-WIZARD-2.7 is unfinished again once another step shows or the steps change', async () => {
    const onFinish = vi.fn();
    const { container, rerender } = renderWizard({ defaultCurrentKey: 'summary', onFinish });
    const root = () => container.firstElementChild;
    await userEvent.click(action('Finish'));
    expect(root()).toHaveAttribute('data-finished', 'true');
    await userEvent.click(action('Back'));
    expect(root()).not.toHaveAttribute('data-finished');
    await userEvent.click(action('Next'));
    await userEvent.click(action('Finish'));
    expect(root()).toHaveAttribute('data-finished', 'true');
    const extra = { id: 'review', label: 'Review', content: <p>Check it.</p> };
    rerender(
      <Wizard
        aria-label="Plan a trip"
        steps={[...tripSteps(), extra]}
        defaultCurrentKey="summary"
        onFinish={onFinish}
      />,
    );
    expect(root()).not.toHaveAttribute('data-finished');
    expect(statuses()).toEqual(['complete', 'complete', 'current', 'upcoming']);
  });

  it('UIC-WIZARD-2.7 does not finish from a finish the wizard left', async () => {
    let settle!: () => void;
    const onFinish = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          settle = resolve;
        }),
    );
    const props = { 'aria-label': 'Plan a trip', steps: tripSteps(), onFinish };
    const { container, rerender } = render(<Wizard {...props} currentKey="summary" />);
    await userEvent.click(action('Finish'));
    rerender(<Wizard {...props} currentKey="note" />);
    await act(async () => settle());
    expect(container.firstElementChild).not.toHaveAttribute('data-finished');
    expect(statuses()).toEqual(['complete', 'current', 'upcoming']);
  });

  it('UIC-WIZARD-2.2 shows the message of a rejected finish or check', async () => {
    const onFinish = vi.fn().mockRejectedValueOnce(new Error('The booking failed.'));
    onFinish.mockRejectedValueOnce('no message');
    render(
      <UiProvider messages={{ actionFailed: 'Something went wrong.' }}>
        <Wizard steps={tripSteps()} defaultCurrentKey="summary" onFinish={onFinish} />
      </UiProvider>,
    );
    await userEvent.click(action('Finish'));
    expect(await screen.findByRole('alert')).toHaveTextContent('The booking failed.');
    expect(statuses()[2]).toBe('error');
    await userEvent.click(action('Finish'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
  });

  it('UIC-WIZARD-2.6 never finishes from a check the wizard left by unmounting', async () => {
    let settle!: (value: boolean) => void;
    let signal: AbortSignal | undefined;
    const validate = (next: AbortSignal) => {
      signal = next;
      return new Promise<boolean>((resolve) => {
        settle = resolve;
      });
    };
    const onFinish = vi.fn();
    const { unmount } = renderWizard({
      steps: tripSteps({ summary: { validate } }),
      defaultCurrentKey: 'summary',
      onFinish,
    });
    await userEvent.click(action('Finish'));
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => settle(true));
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('UIC-WIZARD-2.6 drops a pending check once a controlled wizard shows another step', async () => {
    const checks: { settle: (value: boolean | string) => void; signal: AbortSignal }[] = [];
    const validate = (signal: AbortSignal) =>
      new Promise<boolean | string>((resolve) => {
        checks.push({ settle: resolve, signal });
      });
    const onCurrentKeyChange = vi.fn();
    const steps = tripSteps({ note: { validate } });
    const { rerender, container } = render(
      <Wizard steps={steps} currentKey="note" onCurrentKeyChange={onCurrentKeyChange} />,
    );
    await userEvent.click(action('Next'));
    rerender(<Wizard steps={steps} currentKey="city" onCurrentKeyChange={onCurrentKeyChange} />);
    expect(checks[0]?.signal.aborted).toBe(true);
    expect(container.querySelector('.ui-wizard')).not.toHaveAttribute('data-pending');
    expect(action('Next')).not.toHaveAttribute('data-pending');
    await act(async () => checks[0]?.settle(true));
    expect(onCurrentKeyChange).not.toHaveBeenCalled();
    rerender(<Wizard steps={steps} currentKey="note" onCurrentKeyChange={onCurrentKeyChange} />);
    await userEvent.click(action('Next'));
    expect(checks).toHaveLength(2);
    await act(async () => checks[1]?.settle(true));
    expect(onCurrentKeyChange).toHaveBeenCalledWith('summary');
  });

  it('UIC-WIZARD-2.6 keeps a check running when equal steps are given again', async () => {
    let pass!: (result: boolean) => void;
    const validate = () =>
      new Promise<boolean>((resolve) => {
        pass = resolve;
      });
    const onFinish = vi.fn();
    const { rerender } = render(
      <Wizard
        steps={tripSteps({ summary: { validate } })}
        defaultCurrentKey="summary"
        onFinish={onFinish}
      />,
    );
    await userEvent.click(action('Finish'));
    rerender(
      <Wizard
        steps={tripSteps({ summary: { validate } })}
        defaultCurrentKey="summary"
        onFinish={onFinish}
      />,
    );
    expect(action('Finish')).toHaveAttribute('data-pending');
    await act(async () => pass(true));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('UIC-WIZARD-2.6 ignores a late refusal or error from a check whose workflow was replaced', async () => {
    let refuse!: (error: Error) => void;
    const validate = () =>
      new Promise<boolean>((_, reject) => {
        refuse = reject;
      });
    const onFinish = vi.fn();
    const { rerender } = render(
      <Wizard
        steps={tripSteps({ summary: { validate } })}
        defaultCurrentKey="summary"
        onFinish={onFinish}
      />,
    );
    await userEvent.click(action('Finish'));
    const replaced = [
      { id: 'review', label: 'Review', content: <p>Look it over.</p> },
      { id: 'summary', label: 'Summary', content: <p>All set.</p> },
    ];
    rerender(<Wizard steps={replaced} defaultCurrentKey="summary" onFinish={onFinish} />);
    expect(action('Finish')).not.toHaveAttribute('data-pending');
    await act(async () => refuse(new Error('Too late.')));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(statuses()).toEqual(['complete', 'current']);
    await userEvent.click(action('Finish'));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('UIC-WIZARD-2.6 lets a started finish run while ignoring its outcome after the wizard leaves it', async () => {
    let fail!: (error: Error) => void;
    const onFinish = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
    );
    const { unmount } = renderWizard({ defaultCurrentKey: 'summary', onFinish });
    await userEvent.click(action('Finish'));
    expect(onFinish).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => fail(new Error('The booking failed.')));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('UIC-WIZARD-2.6 finishes a passed check through the workflow it checked, not a replacement', async () => {
    let settleA!: (value: boolean) => void;
    const validateA = () =>
      new Promise<boolean>((resolve) => {
        settleA = resolve;
      });
    const validateB = vi.fn(() => false);
    const onFinishA = vi.fn();
    const onFinishB = vi.fn();
    const { rerender } = render(
      <Wizard steps={record(validateA, 'Record A')} onFinish={onFinishA} />,
    );
    await userEvent.click(action('Finish'));
    rerender(<Wizard steps={record(validateB, 'Record B')} onFinish={onFinishB} />);
    await act(async () => settleA(true));
    expect(onFinishB).not.toHaveBeenCalled();
    expect(validateB).not.toHaveBeenCalled();
    expect(onFinishA).toHaveBeenCalledTimes(1);
  });

  it('UIC-WIZARD-2.6 aborts a check once a keyed wizard moves to another record', async () => {
    const checks: {
      settle: (value: boolean) => void;
      fail: (error: Error) => void;
      signal: AbortSignal;
    }[] = [];
    const validate = (signal: AbortSignal) =>
      new Promise<boolean>((settle, fail) => {
        checks.push({ settle, fail, signal });
      });
    const onFinish = vi.fn<(id: string) => void>();
    const record = (id: string) => (
      <Wizard
        key={id}
        steps={[{ id: 'confirm', label: 'Confirm', content: <p>{id}</p>, validate }]}
        onFinish={() => onFinish(id)}
      />
    );
    const { rerender } = render(record('A'));
    await userEvent.click(action('Finish'));
    rerender(record('B'));
    expect(checks[0]?.signal.aborted).toBe(true);
    expect(action('Finish')).not.toHaveAttribute('data-pending');
    await act(async () => checks[0]?.settle(true));
    expect(onFinish).not.toHaveBeenCalled();
    await userEvent.click(action('Finish'));
    rerender(record('C'));
    await act(async () => checks[1]?.fail(new Error('Too late.')));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(action('Finish'));
    await act(async () => checks[2]?.settle(true));
    expect(onFinish).toHaveBeenCalledExactlyOnceWith('C');
  });

  it('UIC-WIZARD-2.6 keeps a check running through ordinary rerenders with new steps and callbacks', async () => {
    let settle!: (value: boolean) => void;
    const validate = () =>
      new Promise<boolean>((resolve) => {
        settle = resolve;
      });
    const finishes: number[] = [];
    const view = (round: number) => (
      <Wizard
        steps={tripSteps({ summary: { validate } })}
        defaultCurrentKey="summary"
        onFinish={() => void finishes.push(round)}
      />
    );
    const { rerender } = render(view(1));
    await userEvent.click(action('Finish'));
    rerender(view(2));
    expect(action('Finish')).toHaveAttribute('data-pending', 'true');
    await act(async () => settle(true));
    expect(finishes).toEqual([1]);
  });

  it('UIC-WIZARD-2.4 goes back without checking, and returns through the list of steps', async () => {
    const validate = vi.fn(() => true);
    render(<Wizard steps={tripSteps({ note: { validate } })} />);
    await passCity();
    await userEvent.click(action('Back'));
    expect(screen.getByRole('heading', { name: 'City' })).toBeInTheDocument();
    expect(validate).not.toHaveBeenCalled();
    expect(statuses()).toEqual(['current', 'upcoming', 'upcoming']);
    await passCity();
    await userEvent.click(action('Next'));
    expect(validate).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'City Completed Where to' }));
    expect(screen.getByRole('heading', { name: 'City' })).toBeInTheDocument();
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('UIC-WIZARD-2.5 skips an optional step and marks it skipped until it passes', async () => {
    const validate = vi.fn(() => true);
    render(<Wizard steps={tripSteps({ note: { validate } })} />);
    await passCity();
    await userEvent.click(action('Skip'));
    expect(validate).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(statuses()).toEqual(['complete', 'skipped', 'current']);
    await userEvent.click(screen.getByRole('button', { name: 'Note Skipped Optional' }));
    await userEvent.click(action('Next'));
    expect(statuses()).toEqual(['complete', 'complete', 'current']);
  });

  it('UIC-WIZARD-2.5 keeps skipped steps on equivalent renders and clears them for a new workflow', async () => {
    const user = userEvent.setup();
    const { rerender } = renderWizard({ defaultCurrentKey: 'note' });
    await user.click(action('Skip'));
    expect(statuses()).toEqual(['complete', 'skipped', 'current']);

    rerender(<Wizard steps={tripSteps()} defaultCurrentKey="note" />);
    expect(statuses()).toEqual(['complete', 'skipped', 'current']);

    const report = tripSteps({
      note: { label: 'Required note', isOptional: false },
      summary: { id: 'report' },
    });
    rerender(<Wizard steps={report} currentKey="report" />);
    expect(statuses()).toEqual(['complete', 'complete', 'current']);
    await user.click(action('Finish'));
    expect(statuses()).toEqual(['complete', 'complete', 'complete']);

    rerender(<Wizard steps={tripSteps()} currentKey="summary" />);
    expect(statuses()).toEqual(['complete', 'complete', 'current']);
  });

  it('UIC-WIZARD-3.1 moves focus to the new heading after each move, not on the first render', async () => {
    renderWizard();
    expect(document.body).toHaveFocus();
    expect(heading()).toHaveAttribute('tabindex', '-1');
    await passCity();
    expect(screen.getByRole('heading', { name: 'Note' })).toHaveFocus();
    await userEvent.click(action('Skip'));
    expect(screen.getByRole('heading', { name: 'Summary' })).toHaveFocus();
    await userEvent.click(action('Back'));
    expect(screen.getByRole('heading', { name: 'Note' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'City Completed Where to' }));
    expect(screen.getByRole('heading', { name: 'City' })).toHaveFocus();
  });

  it('UIC-WIZARD-3.1 leaves focus alone on an owner move after a move the owner refused', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    const wizard = (currentKey: string) => (
      <>
        <Wizard
          steps={tripSteps()}
          currentKey={currentKey}
          onCurrentKeyChange={onCurrentKeyChange}
        />
        <input aria-label="Elsewhere" />
      </>
    );
    const { rerender } = render(wizard('note'));
    await user.click(action('Next'));
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('summary');
    // The owner keeps the step; later it moves on its own while the reader types elsewhere.
    await user.click(screen.getByRole('textbox', { name: 'Elsewhere' }));
    rerender(wizard('summary'));
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Elsewhere' })).toHaveFocus();
    // A move the owner takes still brings focus to the new heading.
    rerender(wizard('city'));
    await user.click(screen.getByRole('textbox', { name: 'City name' }));
    await user.keyboard('Lisbon');
    await user.click(action('Next'));
    rerender(wizard('note'));
    expect(screen.getByRole('heading', { name: 'Note' })).toHaveFocus();
  });

  it.each(['Elsewhere', 'Note text'])(
    'UIC-WIZARD-3.1 handles focus on %s while a pending step check advances the wizard',
    async (label) => {
      const user = userEvent.setup();
      const check = deferred();
      render(
        <>
          <Wizard
            steps={tripSteps({ note: { validate: () => check.promise } })}
            defaultCurrentKey="note"
          />
          <input aria-label="Elsewhere" />
        </>,
      );
      await user.click(action('Next'));
      expect(action('Next')).toHaveAttribute('data-pending');
      const field = screen.getByRole('textbox', { name: label });
      await user.click(field);
      await act(async () => check.resolve());
      const summary = screen.getByRole('heading', { name: 'Summary' });
      expect(summary).toBeVisible();
      expect(label === 'Elsewhere' ? field : summary).toHaveFocus();
    },
  );

  it('UIC-WIZARD-3.2 works as the body of a modal', async () => {
    render(<TripModal />);
    await userEvent.click(action('Plan a trip'));
    const dialog = screen.getByRole('dialog', { name: 'Plan a trip' });
    expect(
      within(dialog)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Cancel', 'Next']);
    await passCity();
    expect(within(dialog).getByRole('heading', { name: 'Note' })).toHaveFocus();
    await userEvent.click(action('Cancel'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(action('Plan a trip'));
    await passCity();
    await userEvent.click(action('Next'));
    await userEvent.click(action('Finish'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Trip booked')).toBeInTheDocument();
  });
});

const heldTrip = (steps: WizardStep[]) => (
  <Wizard aria-label="Plan a trip" steps={steps} defaultCurrentKey="note" />
);

const tripBesideButton = (steps: WizardStep[]) => (
  <>
    {heldTrip(steps)}
    <button type="button">Outside</button>
  </>
);

describe('Wizard focus after a change by the host', () => {
  it('UIC-WIZARD-3.1 moves focus to the shown heading when the host removes the step holding it', () => {
    const { rerender } = render(heldTrip(tripSteps()));
    act(() => screen.getByRole('textbox', { name: 'Note text' }).focus());
    rerender(heldTrip(tripSteps().filter((step) => step.id !== 'note')));
    expect(heading()).toHaveTextContent('City');
    expect(heading()).toHaveFocus();
  });

  it('UIC-WIZARD-3.1 leaves focus outside the wizard where it is when a step goes', () => {
    const { rerender } = render(tripBesideButton(tripSteps()));
    act(() => screen.getByRole('textbox', { name: 'Note text' }).focus());
    act(() => action('Outside').focus());
    rerender(tripBesideButton(tripSteps().filter((step) => step.id !== 'note')));
    expect(action('Outside')).toHaveFocus();
  });
});
