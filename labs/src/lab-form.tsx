// Shared lab helpers: a native form that shows what it submits, and a mount-on-demand switch.

import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { LabOutput } from './lab-output.js';

/** The form's entries as `name=value`, in order, or `nothing` for an empty submission. */
export function describeEntries(form: HTMLFormElement): string {
  const entries = [...new FormData(form)].map(
    ([name, value]) => `${name}=${typeof value === 'string' ? value : value.name}`,
  );
  return entries.join(', ') || 'nothing';
}

/**
 * A native form with Submit and Reset. A submission the browser lets through shows its entries
 * under `Submitted` (the browser itself blocks a native constraint it finds unmet).
 */
export function LabForm({
  label,
  children,
  noValidate = false,
}: {
  label: string;
  children: ReactNode;
  /** Skips the browser's constraint check, as a form with `aria` validation does. */
  noValidate?: boolean;
}) {
  const [submitted, setSubmitted] = useState('not yet');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(describeEntries(event.currentTarget));
  };
  return (
    <form aria-label={label} noValidate={noValidate} onSubmit={submit} data-lab-form={label}>
      {children}
      <Button type="submit" variant="primary">
        Submit
      </Button>
      <Button type="reset">Reset</Button>
      <LabOutput name={`${label} submitted`}>{submitted}</LabOutput>
    </form>
  );
}

/** Mounts its content on demand, so an `autoFocus` or a `defaultOpen` can be seen acting as it mounts. */
export function MountOnDemand({
  label,
  children,
}: {
  /** What the button mounts, or both of the button's captions. */
  label: string | { mount: string; remove: string };
  children: ReactNode;
}) {
  const [isMounted, setMounted] = useState(false);
  const { mount, remove } =
    typeof label === 'string' ? { mount: `Mount ${label}`, remove: `Remove ${label}` } : label;
  return (
    <>
      <Button onPress={() => setMounted((current) => !current)}>
        {isMounted ? remove : mount}
      </Button>
      {isMounted ? children : null}
    </>
  );
}

/** A native draft field: Escape clears a draft first, and closes what holds the field once it is empty. */
export function DraftField({ label }: { label: string }) {
  return (
    <label>
      {label}{' '}
      <input
        data-lab-draft=""
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.currentTarget.value === '') return;
          event.currentTarget.value = '';
          event.preventDefault();
        }}
      />
    </label>
  );
}
