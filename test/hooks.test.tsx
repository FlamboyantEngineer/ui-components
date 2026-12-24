import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createHooks, measuredProperty } from '../src/core/hooks.js';
import { parseHookTable } from './hook-table.js';
import { expectHooksMatchSpec, specRegistry } from './hooks.js';

const spec = parseHookTable(
  'SAMPLE',
  `# Sample

## Hooks

| Hook | Kind | Values | Description |
| --- | --- | --- | --- |
| \`ui-sample\` | root | | Root. |
| \`ui-sample__label\` | slot | | Label. |
| \`ui-sample__icon\` | slot | | Icon. |
| \`data-variant\` | attribute | \`primary\`, \`secondary\` | Emphasis. |
| \`data-busy\` | state | \`true\` | While busy. |
| \`data-index\` | attribute | | Position. |
| \`--ui-sample-width\` | property | | Measured width. |
`,
);

const hooks = createHooks('sample', ['label', 'icon', 'extra']);

function Sample({
  variant = 'primary',
  busy = false,
  extra = false,
  icon = true,
  ...rest
}: {
  variant?: string;
  busy?: boolean;
  extra?: boolean;
  icon?: boolean;
  [key: `data-${string}`]: string;
}) {
  return (
    <div
      {...hooks.root({ props: rest, data: { variant, busy, index: 3 } })}
      style={measuredProperty('sample-width', '10px')}
    >
      <span {...hooks.slot('label')}>Label</span>
      {icon ? <span {...hooks.slot('icon')} /> : null}
      {extra ? <span {...hooks.slot('extra')} /> : null}
    </div>
  );
}

const slotted = parseHookTable(
  'SLOTTED',
  `# Slotted

## Hooks

| Hook | Kind | Values | Description |
| --- | --- | --- | --- |
| \`ui-slotted\` | root | \`slotted\` | Root. |
| \`ui-slotted__title\` | slot | \`slotted-title\` | Title. |
| \`ui-slotted__close\` | slot | \`slotted-close\` | Close button (also \`ui-button\`). |
| \`ui-slotted__note\` | slot | | Note. |
`,
);

const slottedHooks = createHooks('slotted', ['title', 'close', 'note'], {
  root: 'slotted',
  title: 'slotted-title',
  close: 'slotted-close',
});

function Slotted({ title = 'slotted-title' }: { title?: string }) {
  return (
    <div {...slottedHooks.root()}>
      <h2 {...slottedHooks.slot('title')} data-slot={title}>
        Title
      </h2>
      <span {...slottedHooks.slot('note')}>Note</span>
      <span {...slottedHooks.slot('close')} className="ui-slotted__close ui-button" />
    </div>
  );
}

function failureOf(run: () => void): string {
  try {
    run();
  } catch (error) {
    return String(error);
  }
  return '';
}

describe('expectHooksMatchSpec', () => {
  it('UIC-HOOKS-4.1 passes markup that matches the spec', () => {
    const { container } = render(<Sample busy />);
    expectHooksMatchSpec(container, spec, { slots: 'all' });
  });

  it('UIC-HOOKS-4.1 fails on an undeclared slot class', () => {
    const { container } = render(<Sample extra />);
    expect(failureOf(() => expectHooksMatchSpec(container, spec))).toContain(
      'class ui-sample__extra is not declared in any spec',
    );
  });

  it('UIC-HOOKS-4.1 fails on an undeclared attribute or a value outside the list', () => {
    const { container } = render(<Sample variant="loud" data-note="x" />);
    const failure = failureOf(() => expectHooksMatchSpec(container, spec));
    expect(failure).toContain('data-variant="loud", expected one of primary, secondary');
    expect(failure).toContain('undeclared data-note="x"');
  });

  it('UIC-HOOKS-4.1 exempts declared caller attributes', () => {
    const { container } = render(<Sample data-note="x" />);
    expectHooksMatchSpec(container, spec, { callerAttributes: ['data-note'] });
  });

  it('UIC-HOOKS-4.1 fails when a required slot or the root is missing', () => {
    const { container } = render(<Sample icon={false} />);
    expect(failureOf(() => expectHooksMatchSpec(container, spec, { slots: ['icon'] }))).toContain(
      'slot ui-sample__icon did not render',
    );
    const empty = render(<p />).container;
    expect(failureOf(() => expectHooksMatchSpec(empty, spec))).toContain(
      'none of the roots ui-sample rendered',
    );
  });

  it("UIC-HOOKS-1.5 UIC-HOOKS-4.1 checks data-slot names, preferring a composed part's own", () => {
    expectHooksMatchSpec(render(<Slotted />).container, slotted, { slots: 'all' });
    const failure = failureOf(() =>
      expectHooksMatchSpec(render(<Slotted title="card-title" />).container, slotted),
    );
    expect(failure).toContain('has data-slot="card-title", expected slotted-title');
  });

  it('UIC-HOOKS-1.5 UIC-HOOKS-4.1 fails on a missing or undeclared data-slot', () => {
    const missing = render(<div className="ui-slotted" />).container;
    expect(failureOf(() => expectHooksMatchSpec(missing, slotted))).toContain(
      'ui-slotted lacks data-slot slotted',
    );
    const stray = render(<div className="ui-sample" data-slot="x" />).container;
    expect(failureOf(() => expectHooksMatchSpec(stray, spec))).toContain(
      'has data-slot="x", which no spec declares',
    );
  });

  it('UIC-HOOKS-1.6 UIC-HOOKS-4.1 checks the names a presentation gives in place of the declared', () => {
    const named = render(
      <div {...slottedHooks.root()} data-slot="panel">
        <span {...slottedHooks.slot('title')} />
        <span {...slottedHooks.slot('note')} data-slot="panel-note" />
      </div>,
    ).container;
    const dataSlots = {
      'ui-slotted': 'panel',
      'ui-slotted__title': null,
      'ui-slotted__note': 'panel-note',
    };
    expect(failureOf(() => expectHooksMatchSpec(named, slotted))).toContain(
      'ui-slotted has data-slot="panel", expected slotted',
    );
    expect(failureOf(() => expectHooksMatchSpec(named, slotted, { dataSlots }))).toContain(
      'ui-slotted__title has data-slot="slotted-title", which no spec declares',
    );
    expectHooksMatchSpec(named, slotted, {
      dataSlots: { ...dataSlots, 'ui-slotted__title': 'slotted-title' },
    });
  });

  it('UIC-HOOKS-4.1 takes the spec hook tables parsed once for the run, across module resets', async () => {
    const button = specRegistry.get('BUTTON');
    expect(button?.hooks.length).toBeGreaterThan(0);
    vi.resetModules();
    const reloaded = await import('./hooks.js');
    expect(reloaded.specRegistry.get('BUTTON')).toBe(button);
  });
});
