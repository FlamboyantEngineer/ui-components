import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { FolderGlyph } from '../../core/glyphs.js';
import { DockPanel, DockPanelPane, DockPanelSegment } from './dock-panel.js';

describe('DockPanelSegment', () => {
  it('UIC-DOCK-PANEL-1.9 sits under the panes, hidden while collapsed, and keeps its content', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DockPanel
        label="Workspace"
        segment={
          <DockPanelSegment label="Graph" data-testid="segment">
            <input aria-label="Filter" />
          </DockPanelSegment>
        }
      >
        <DockPanelPane id="files" label="Files" icon={FolderGlyph}>
          Files
        </DockPanelPane>
      </DockPanel>,
    );
    const slot = container.querySelector('.ui-dock-panel__segment');
    expect(slot?.previousElementSibling).toHaveClass('ui-dock-panel__body');
    const segment = screen.getByRole('region', { name: 'Graph' });
    expect(segment).toHaveClass('ui-dock-panel-segment');
    expect(segment).toHaveStyle({ height: '240px' });
    await user.type(within(segment).getByRole('textbox', { name: 'Filter' }), 'main');
    await user.click(screen.getByRole('button', { name: 'Collapse Workspace' }));
    expect(slot).toHaveAttribute('hidden');
    await user.click(screen.getByRole('button', { name: 'Expand Workspace' }));
    expect(screen.getByRole('textbox', { name: 'Filter' })).toHaveValue('main');
    expectHooksMatchSpec(container, 'DOCK-PANEL', {
      callerAttributes: ['data-testid'],
      slots: [
        'ui-dock-panel__segment',
        'ui-dock-panel-segment__handle',
        'ui-dock-panel-segment__header',
        'ui-dock-panel-segment__title',
        'ui-dock-panel-segment__actions',
        'ui-dock-panel-segment__content',
      ],
    });
  });

  it('UIC-DOCK-PANEL-1.9 resizes from its top separator within its bounds and never collapses', async () => {
    const user = userEvent.setup();
    const onSizeChange = vi.fn();
    const onSizeChangeEnd = vi.fn();
    render(
      <DockPanelSegment
        label="Graph"
        defaultSize={150}
        minSize={140}
        maxSize={200}
        onSizeChange={onSizeChange}
        onSizeChangeEnd={onSizeChangeEnd}
      >
        Content
      </DockPanelSegment>,
    );
    const separator = screen.getByRole('separator', { name: 'Resize Graph' });
    expect(separator).toHaveAttribute('aria-valuenow', '150');
    separator.focus();
    await user.keyboard('{ArrowUp}');
    expect(onSizeChangeEnd).toHaveBeenLastCalledWith(160);
    expect(screen.getByRole('region', { name: 'Graph' })).toHaveStyle({ height: '160px' });
    await user.keyboard('{End}');
    expect(onSizeChangeEnd).toHaveBeenLastCalledWith(200);
    await user.keyboard('{Home}');
    expect(onSizeChangeEnd).toHaveBeenLastCalledWith(140);
    expect(onSizeChange).toHaveBeenCalled();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('UIC-DOCK-PANEL-1.9 follows a controlled size', () => {
    const { rerender } = render(<DockPanelSegment label="Graph" size={300} />);
    expect(screen.getByRole('region', { name: 'Graph' })).toHaveStyle({ height: '300px' });
    rerender(<DockPanelSegment label="Graph" size={900} />);
    expect(screen.getByRole('region', { name: 'Graph' })).toHaveStyle({ height: '480px' });
  });
});
