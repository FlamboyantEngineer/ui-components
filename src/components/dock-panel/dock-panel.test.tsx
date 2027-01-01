import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, useEffect, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addFile, Panel, panelRoot as root } from '../../../test/dock-panel-fixtures.js';
import { stubSizes } from '../../../test/element-size.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { hydrateServerHtml } from '../../../test/hydrate.js';
import { EditGlyph, FolderGlyph, InfoGlyph, WarningGlyph } from '../../core/glyphs.js';
import { isElement } from '../../utils/is-element.js';
import { requireDefined } from '../../utils/require-defined.js';
import { DockPanel, DockPanelPane } from './dock-panel.js';

beforeEach(() => {
  addFile.mockClear();
});

describe('DockPanel structure', () => {
  it('UIC-DOCK-PANEL-1.1 UIC-DOCK-PANEL-1.5 renders a named region with tabs, a separator and the panes', () => {
    const { container } = render(
      <Panel className="inspector" id="details" data-area="side" showEdgeFades />,
    );
    const panel = screen.getByRole('region', { name: 'Details' });
    expect(panel.tagName).toBe('SECTION');
    expect(panel).toHaveAttribute('id', 'details');
    expect(panel).toHaveClass('ui-dock-panel', 'inspector');
    expect(panel).toHaveAttribute('data-area', 'side');
    expect(panel).toHaveAttribute('data-position', 'end');
    expect(within(panel).getByRole('tablist', { name: 'Details' })).toBeInTheDocument();
    expect(within(panel).getByRole('separator')).toBeInTheDocument();
    expect(container.querySelectorAll('.ui-dock-panel__pane')).toHaveLength(3);
    expect(screen.queryByText('Not a pane')).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'DOCK-PANEL', {
      slots: [
        'tabs',
        'header',
        'strip',
        'tab-list',
        'tab',
        'fade',
        'toggle',
        'handle',
        'body',
        'panes',
        'pane',
        'actions',
        'content',
        'footer',
      ],
      callerAttributes: ['data-area'],
    });
  });

  it('UIC-DOCK-PANEL-2.5 draws strip fades only when enabled', () => {
    const { container, rerender } = render(<Panel />);
    expect(container.querySelector('.ui-dock-panel__fade')).toBeNull();
    rerender(<Panel showEdgeFades />);
    expect(container.querySelectorAll('.ui-dock-panel__fade')).toHaveLength(2);
  });

  it('UIC-DOCK-PANEL-2.5 follows the scrolling of its strips only while fades are drawn', () => {
    const listen = vi.spyOn(HTMLElement.prototype, 'addEventListener');
    const strips = () =>
      listen.mock.contexts.filter(
        (element, index) =>
          listen.mock.calls[index]?.[0] === 'scroll' &&
          isElement(element) &&
          element.matches('.ui-dock-panel__tab-list, .ui-dock-panel__launchers'),
      );
    const { rerender } = render(<Panel />);
    // The tab list follows its own scrolling for its overflow, whatever the panel draws.
    const own = strips().length;
    rerender(<Panel showEdgeFades />);
    expect(strips().length).toBeGreaterThan(own);
    listen.mockRestore();
  });

  it('UIC-DOCK-PANEL-1.1 reads panes inside fragments and leaves other elements out', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const isAdmin = true;
    render(
      <DockPanel label="Tools">
        <DockPanelPane id="a" label="Alpha" icon={InfoGlyph}>
          Alpha content
        </DockPanelPane>
        {isAdmin && (
          <>
            <DockPanelPane id="b" label="Bravo" icon={EditGlyph}>
              Bravo content
            </DockPanelPane>
            <>
              <DockPanelPane id="c" label="Charlie" icon={FolderGlyph}>
                Charlie content
              </DockPanelPane>
            </>
          </>
        )}
        <aside>Stray note</aside>
      </DockPanel>,
    );
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Alpha',
      'Bravo',
      'Charlie',
    ]);
    expect(screen.queryByText('Stray note')).not.toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('<aside> is left out'));
    warn.mockRestore();
  });

  it('UIC-DOCK-PANEL-1.1 publishes each position', () => {
    const { container, rerender } = render(<Panel position="start" />);
    expect(root(container)).toHaveAttribute('data-position', 'start');
    rerender(<Panel position="bottom" />);
    expect(root(container)).toHaveAttribute('data-position', 'bottom');
  });

  it('UIC-DOCK-PANEL-1.2 draws a tab per pane with its icon, label and capped count', () => {
    render(
      <DockPanel label="Output" position="bottom">
        <DockPanelPane id="log" label="Log" icon={InfoGlyph} count={120}>
          Log lines
        </DockPanelPane>
        <DockPanelPane id="warnings" label="Warnings" icon={WarningGlyph} count={9}>
          None
        </DockPanelPane>
      </DockPanel>,
    );
    const log = screen.getByRole('tab', { name: /Log/ });
    expect(log).toHaveClass('ui-dock-panel__tab', 'ui-tabs__tab');
    expect(log).toHaveAttribute('aria-selected', 'true');
    expect(log.querySelector('[data-glyph="info"]')).not.toBeNull();
    expect(log).toHaveTextContent('9+');
    expect(log).toHaveAccessibleDescription('120 items');
    expect(screen.getByRole('tab', { name: /Warnings/ })).toHaveTextContent('9');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Log lines');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', log.id);
    expect(log).toHaveAttribute('aria-controls', screen.getByRole('tabpanel').id);
  });

  it('UIC-DOCK-PANEL-1.3 draws the collapsed launchers with labels and full-count descriptions', () => {
    const { container } = render(<Panel defaultExpanded={false} />);
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    const toolbar = screen.getByRole('toolbar', { name: 'Details panes' });
    expect(toolbar).toHaveAttribute('aria-orientation', 'vertical');
    expect(toolbar).toHaveAttribute('data-orientation', 'vertical');
    const files = within(toolbar).getByRole('button', { name: 'Files' });
    expect(files).toHaveClass('ui-dock-panel__launcher');
    expect(files).toHaveAttribute('data-selected', 'true');
    expect(files).toHaveAttribute('aria-expanded', 'false');
    expect(files.querySelector('.ui-dock-panel__launcher-label')).toHaveTextContent('Files');
    expect(files.querySelector('[data-glyph="folder"]')).not.toBeNull();
    const people = within(toolbar).getByRole('button', { name: 'People' });
    expect(people).toHaveAccessibleDescription('3 items');
    const count = requireDefined(people.querySelector('.ui-dock-panel__count'));
    expect(count).toHaveClass('ui-badge');
    expect(count).toHaveAttribute('aria-hidden', 'true');
    expect(within(toolbar).getByRole('button', { name: 'Locked' })).toBeDisabled();
    expect(within(toolbar).queryByRole('tooltip')).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'DOCK-PANEL', {
      slots: ['launchers', 'launcher', 'launcher-icon', 'launcher-label', 'count'],
    });
  });

  it('UIC-DOCK-PANEL-1.3 caps launcher counts and lays a bottom rail out in a row', () => {
    render(
      <DockPanel label="Output" position="bottom" defaultExpanded={false}>
        <DockPanelPane id="log" label="Log" icon={InfoGlyph} count={120}>
          Log
        </DockPanelPane>
      </DockPanel>,
    );
    expect(screen.getByRole('toolbar')).toHaveAttribute('aria-orientation', 'horizontal');
    const log = screen.getByRole('button', { name: 'Log' });
    expect(log.querySelector('.ui-dock-panel__count')).toHaveTextContent('9+');
    expect(log).toHaveAccessibleDescription('120 items');
  });

  it('UIC-DOCK-PANEL-1.4 draws pane actions, content and footer without a title', async () => {
    const { container } = render(<Panel />);
    const files = screen.getByRole('tabpanel', { name: 'Files' });
    expect(files).toHaveClass('ui-dock-panel__pane');
    expect(within(files).queryByRole('heading')).not.toBeInTheDocument();
    expect(files.querySelector('.ui-dock-panel__actions')).toHaveClass('ui-action-row');
    await userEvent.click(within(files).getByRole('button', { name: 'Add' }));
    expect(addFile).toHaveBeenCalledTimes(1);
    expect(files.querySelector('.ui-dock-panel__content')).not.toHaveAttribute('tabindex');
    expect(files.querySelector('.ui-dock-panel__footer')).toHaveTextContent('Three files');
    const people = requireDefined(
      [...container.querySelectorAll('.ui-dock-panel__pane')].find((pane) =>
        pane.textContent.includes('Maria Santos'),
      ),
    );
    expect(people.querySelector('.ui-dock-panel__actions')).toBeNull();
    expect(people.querySelector('.ui-dock-panel__footer')).toBeNull();
  });

  it('UIC-DOCK-PANEL-1.4 makes content that overflows a tab stop named by its pane', () => {
    stubSizes({ '.ui-dock-panel__content': { clientHeight: 200, scrollHeight: 600 } });
    render(<Panel />);
    const files = screen.getByRole('tabpanel', { name: 'Files' });
    const content = within(files).getByRole('group', { name: 'Files' });
    expect(content).toHaveClass('ui-dock-panel__content');
    expect(content).toHaveAttribute('tabindex', '0');
  });

  it('UIC-DOCK-PANEL-1.4 UIC-DOCK-PANEL-1.5 takes caller hooks and renders alone', () => {
    const alone = createRef<HTMLDivElement>();
    const { container } = render(
      <>
        <DockPanel label="Nested">
          <DockPanelPane id="a" label="Notes" icon={EditGlyph} className="notes" data-kind="text">
            Text
          </DockPanelPane>
        </DockPanel>
        <DockPanelPane ref={alone} id="alone" label="Alone" icon={InfoGlyph}>
          Standalone
        </DockPanelPane>
      </>,
    );
    expect(alone.current).toHaveClass('ui-dock-panel__pane');
    expect(alone.current).toContainElement(screen.getByText('Standalone'));
    const notes = screen.getByRole('tabpanel', { name: 'Notes' });
    expect(notes).toHaveClass('ui-dock-panel__pane', 'notes');
    expect(notes).toHaveAttribute('data-kind', 'text');
    expect(screen.getByText('Standalone')).toBeVisible();
    expectHooksMatchSpec(container, 'DOCK-PANEL', { callerAttributes: ['data-kind'] });
  });

  it('UIC-DOCK-PANEL-1.1 renders the panes in place on the server and hydrates without errors', async () => {
    const { host } = await hydrateServerHtml(<Panel />, {
      onServer: (host) => {
        expect(host.querySelectorAll('.ui-dock-panel__body > .ui-dock-panel__pane')).toHaveLength(
          3,
        );
      },
    });
    expect(host.querySelectorAll('.ui-dock-panel__panes > .ui-dock-panel__pane')).toHaveLength(3);
  });
});

describe('DockPanel panes', () => {
  it('UIC-DOCK-PANEL-2.1 selects the first enabled pane, a default or a controlled key', async () => {
    const onSelectionChange = vi.fn();
    const { rerender } = render(<Panel defaultSelectedKey="locked" />);
    expect(screen.getByRole('tabpanel', { name: 'Files' })).toBeVisible();
    rerender(<Panel key="b" defaultSelectedKey="people" />);
    expect(screen.getByRole('tabpanel', { name: /People/ })).toBeVisible();
    rerender(<Panel key="c" selectedKey="files" onSelectionChange={onSelectionChange} />);
    await userEvent.click(screen.getByRole('tab', { name: /People/ }));
    expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith('people');
    expect(screen.getByRole('tabpanel', { name: 'Files' })).toBeVisible();
    await userEvent.click(screen.getByRole('tab', { name: 'Files' }));
    expect(onSelectionChange).toHaveBeenCalledOnce();
  });

  it('UIC-DOCK-PANEL-2.1 keeps the selection while collapsed', async () => {
    render(<Panel defaultSelectedKey="people" />);
    await userEvent.click(screen.getByRole('button', { name: 'Collapse Details' }));
    expect(screen.getByRole('button', { name: 'People' })).toHaveAttribute('data-selected', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Expand Details' }));
    expect(screen.getByRole('tab', { name: /People/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('UIC-DOCK-PANEL-2.2 collapses and expands with the toggle, pointing toward the edge', async () => {
    const onExpandedChange = vi.fn();
    const { container } = render(<Panel onExpandedChange={onExpandedChange} />);
    const toggle = screen.getByRole('button', { name: 'Collapse Details' });
    expect(toggle).toHaveClass('ui-dock-panel__toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute(
      'aria-controls',
      requireDefined(container.querySelector('.ui-dock-panel__body')).id,
    );
    expect(toggle.querySelector('[data-glyph="chevron-double-right"]')).not.toBeNull();
    expect(root(container)).toHaveAttribute('data-expanded', 'true');
    await userEvent.click(toggle);
    expect(onExpandedChange).toHaveBeenLastCalledWith(false);
    expect(root(container)).not.toHaveAttribute('data-expanded');
    expect(toggle).toHaveAccessibleName('Expand Details');
    expect(toggle).toHaveFocus();
    expect(toggle.querySelector('[data-glyph="chevron-double-left"]')).not.toBeNull();
    expect(container.querySelector('.ui-dock-panel__body')).not.toBeVisible();
  });

  it('UIC-DOCK-PANEL-2.2 expands from a launcher, which re-activates the selected pane idempotently', async () => {
    const onSelectionChange = vi.fn();
    const onExpandedChange = vi.fn();
    const { rerender } = render(
      <Panel defaultExpanded={false} {...{ onSelectionChange, onExpandedChange }} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Files' }));
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(onExpandedChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(screen.getByRole('tabpanel', { name: 'Files' })).toBeVisible();
    rerender(<Panel key="b" isExpanded={false} {...{ onSelectionChange, onExpandedChange }} />);
    screen.getByRole('button', { name: 'People' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith('people');
  });

  it('UIC-DOCK-PANEL-2.2 refuses the toggle and the separator without an enabled pane', () => {
    render(
      <DockPanel label="Empty">
        <DockPanelPane id="a" label="Off" icon={FolderGlyph} isDisabled>
          Off
        </DockPanelPane>
      </DockPanel>,
    );
    expect(screen.getByRole('button', { name: 'Expand Empty' })).toBeDisabled();
    expect(screen.getByRole('separator')).toHaveAttribute('aria-disabled', 'true');
  });

  it('UIC-DOCK-PANEL-2.3 keeps every pane mounted, hidden and inert through switching and collapsing', async () => {
    const mounts = vi.fn<(label: string) => void>();
    function Draft({ label }: { label: string }) {
      const [value, setValue] = useState('');
      useEffect(() => mounts(label), [label]);
      return (
        <input
          aria-label={label}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      );
    }
    render(
      <DockPanel label="Details">
        <DockPanelPane id="notes" label="Notes" icon={EditGlyph}>
          <Draft label="Note draft" />
        </DockPanelPane>
        <DockPanelPane id="files" label="Files" icon={FolderGlyph}>
          <Draft label="File draft" />
        </DockPanelPane>
      </DockPanel>,
    );
    await userEvent.type(screen.getByRole('textbox', { name: 'Note draft' }), 'Unsaved');
    await userEvent.click(screen.getByRole('tab', { name: 'Files' }));
    const hidden = requireDefined(
      screen.getByRole('textbox', { name: 'Note draft', hidden: true }).closest('[hidden]'),
    );
    expect(hidden).toHaveAttribute('inert');
    expect(hidden).toHaveAttribute('data-inert', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Collapse Details' }));
    await userEvent.click(screen.getByRole('button', { name: 'Notes' }));
    expect(screen.getByRole('textbox', { name: 'Note draft' })).toHaveValue('Unsaved');
    expect(mounts.mock.calls).toEqual([['Note draft'], ['File draft']]);
  });
});

function renderTools(names: readonly string[], disabledName?: string) {
  return (
    <DockPanel label="Tools" defaultExpanded={false}>
      {names.map((name) => (
        <DockPanelPane
          key={name}
          id={name}
          label={name}
          icon={FolderGlyph}
          isDisabled={name === disabledName}
        >
          {name} content
        </DockPanelPane>
      ))}
    </DockPanel>
  );
}

describe('DockPanel keyboard and focus', () => {
  it('UIC-DOCK-PANEL-2.4 selects tabs with the arrow keys, Home and End, skipping disabled ones', async () => {
    render(<Panel />);
    act(() => screen.getByRole('tab', { name: 'Files' }).focus());
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: /People/ })).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('tab', { name: /People/ })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Files' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Collapse Details' })).toHaveFocus();
  });

  it('UIC-DOCK-PANEL-2.4 moves between launchers without activating them, then hands focus to the tab', async () => {
    const onExpandedChange = vi.fn();
    render(<Panel defaultExpanded={false} onExpandedChange={onExpandedChange} />);
    act(() => screen.getByRole('button', { name: 'Files' }).focus());
    // Before the first launcher the arrow stops, rather than focus the toolbar itself.
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('button', { name: 'Files' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('button', { name: 'People' })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('button', { name: 'Files' })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('button', { name: 'People' })).toHaveFocus();
    expect(onExpandedChange).not.toHaveBeenCalled();
    await userEvent.keyboard(' ');
    expect(screen.getByRole('tab', { name: /People/ })).toHaveFocus();
  });

  it('UIC-DOCK-PANEL-2.4 focuses the launcher pressed after leaving the rail, and Tab returns to the last one', async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="Note" />
        {/* The host keeps the panel collapsed, so the launchers stay. */}
        <Panel isExpanded={false} />
      </>,
    );
    const note = screen.getByRole('textbox', { name: 'Note' });
    const people = screen.getByRole('button', { name: 'People' });
    await user.click(screen.getByRole('button', { name: 'Files' }));
    await user.click(note);
    await user.click(people);
    expect(people).toHaveFocus();
    await user.click(note);
    act(() => people.focus());
    await user.tab({ shift: true });
    await user.tab();
    expect(people).toHaveFocus();
    await user.keyboard('{Home}{ArrowUp}');
    expect(screen.getByRole('button', { name: 'Files' })).toHaveFocus();
  });

  it('UIC-DOCK-PANEL-2.4 returns focus to the launcher when the panel collapses from outside', () => {
    const { rerender } = render(<Panel isExpanded />);
    act(() => screen.getByRole('textbox', { name: 'File filter' }).focus());
    rerender(<Panel isExpanded={false} />);
    expect(screen.getByRole('button', { name: 'Files' })).toHaveFocus();
  });

  it('UIC-DOCK-PANEL-2.4 recovers focus in current launcher order when a pane is removed', async () => {
    const user = userEvent.setup();
    const { rerender } = render(renderTools(['Notes', 'Links', 'Files']));
    const files = screen.getByRole('button', { name: 'Files' });
    act(() => files.focus());
    rerender(renderTools(['Files', 'Links', 'Notes']));
    expect(files).toHaveFocus();
    rerender(renderTools(['Links', 'Notes']));
    expect(files).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Links' })).toHaveFocus();

    rerender(renderTools(['Files', 'Links', 'Notes']));
    const restored = screen.getByRole('button', { name: 'Files' });
    expect(restored).not.toBe(files);
    act(() => restored.focus());
    await user.keyboard('{Enter}');
    expect(screen.getByRole('tab', { name: 'Files' })).toHaveFocus();
  });

  it('UIC-DOCK-PANEL-2.4 gives focus to the first enabled launcher when its focused launcher is disabled', () => {
    const names = ['Notes', 'Links', 'Files'];
    const { rerender } = render(renderTools(names));
    const files = screen.getByRole('button', { name: 'Files' });
    act(() => files.focus());
    expect(files).toHaveFocus();
    rerender(renderTools(names, 'Files'));
    expect(files).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Notes' })).toHaveFocus();
  });
});

const renderPanel = (isExpanded: boolean, custom = false) => (
  <DockPanel label="Counts" isExpanded={isExpanded}>
    <DockPanelPane
      id="notes"
      label="Notes"
      icon={InfoGlyph}
      count={128}
      countVariant={custom ? 'solid' : undefined}
      launcherCountVariant={custom ? 'subtle' : undefined}
    >
      Content
    </DockPanelPane>
  </DockPanel>
);

it('UIC-DOCK-PANEL-1.2 UIC-DOCK-PANEL-1.3 propagates independent expanded and collapsed count variants', () => {
  const { container, rerender } = render(renderPanel(true));
  expect(container.querySelector('.ui-tabs__count')).toHaveAttribute('data-variant', 'subtle');
  rerender(renderPanel(false));
  expect(container.querySelector('.ui-dock-panel__count')).toHaveAttribute('data-variant', 'solid');
  rerender(renderPanel(true, true));
  expect(container.querySelector('.ui-tabs__count')).toHaveAttribute('data-variant', 'solid');
  rerender(renderPanel(false, true));
  expect(container.querySelector('.ui-dock-panel__count')).toHaveAttribute(
    'data-variant',
    'subtle',
  );
});

it('UIC-DOCK-PANEL-1.2 keeps a pane count tone on its tab and its collapsed launcher', async () => {
  const user = userEvent.setup();
  const { container } = render(
    <DockPanel label="Checks">
      <DockPanelPane id="errors" label="Errors" icon={WarningGlyph} count={3} countTone="danger">
        Errors
      </DockPanelPane>
    </DockPanel>,
  );
  const tabCount = container.querySelector('.ui-dock-panel__tab .ui-badge');
  expect(tabCount).toHaveAttribute('data-tone', 'danger');
  expect(tabCount).toHaveAttribute('data-variant', 'solid');
  await user.click(screen.getByRole('button', { name: 'Collapse Checks' }));
  const launcher = within(screen.getByRole('toolbar')).getByRole('button', { name: 'Errors' });
  const launcherCount = launcher.querySelector('.ui-dock-panel__count');
  expect(launcherCount).toHaveAttribute('data-tone', 'danger');
  expect(launcherCount).toHaveAttribute('data-variant', 'solid');
});
