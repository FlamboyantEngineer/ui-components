import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { SplitView } from './split-view.js';

const panes = [
  { id: 'list', defaultSize: 40 },
  { id: 'detail', defaultSize: 60 },
];

describe('SplitView frame', () => {
  it('UIC-SPLIT-VIEW-1.4 publishes whether the split draws its frame', () => {
    const { container, rerender } = render(
      <SplitView>
        <div>List</div>
        <div>Detail</div>
      </SplitView>,
    );
    const root = () => container.querySelector('.ui-split-view');
    expect(root()).toHaveAttribute('data-bordered', 'true');
    rerender(
      <SplitView isBordered={false}>
        <div>List</div>
        <div>Detail</div>
      </SplitView>,
    );
    expect(root()).toHaveAttribute('data-bordered', 'false');
    rerender(
      <SplitView panes={panes} isBordered={false}>
        <div>List</div>
        <div>Detail</div>
      </SplitView>,
    );
    expect(root()).toHaveAttribute('data-bordered', 'false');
    expect(root()).toHaveAttribute('data-resizable', 'true');
    expectHooksMatchSpec(container, 'SPLIT-VIEW');
  });
});
