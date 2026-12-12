import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Frame,
  Panel,
  panelRoot as root,
  resizeFrame,
  settleDrawer,
  stubFrames,
  stubSheet,
} from '../../../test/dock-panel-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import type { DockPanelHandle } from './index.js';

beforeEach(() => {
  stubFrames();
  Element.prototype.scrollTo = () => {};
});

afterEach(() => {
  vi.unstubAllGlobals();
  // @ts-expect-error -- jsdom has no scrollTo; React Aria's sheet calls it.
  delete Element.prototype.scrollTo;
});

describe('DockPanel forced collapse', () => {
  it('UIC-DOCK-PANEL-3.6 stays collapsed below collapseBelow, its controls disabled, and expands again with room', async () => {
    const onExpandedChange = vi.fn();
    const storage = createMemoryStorage();
    const { container } = render(
      <UiProvider storage={storage}>
        <Frame>
          <Panel collapseBelow={800} persistKey="details" onExpandedChange={onExpandedChange} />
        </Frame>
      </UiProvider>,
    );
    resizeFrame(700, 500);
    const panel = root(container);
    expect(panel).toHaveAttribute('data-collapse-forced', 'true');
    expect(panel).not.toHaveAttribute('data-expanded');
    expect(panel.style.width).toBe('');
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Expand Details' });
    expect(toggle).toBeDisabled();
    const people = screen.getByRole('button', { name: 'People' });
    expect(people).toBeDisabled();
    await userEvent.click(people);
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(storage.getItem('details:expanded')).toBeNull();
    resizeFrame(900, 500);
    expect(panel).toHaveAttribute('data-expanded', 'true');
    expect(panel).not.toHaveAttribute('data-collapse-forced');
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('UIC-DOCK-PANEL-3.3 drops the collapsed separator when resizableWhileCollapsed is false', () => {
    const { rerender } = render(<Panel defaultExpanded={false} resizableWhileCollapsed={false} />);
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
    rerender(<Panel defaultExpanded={false} />);
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });
});

describe('DockPanel handle', () => {
  it('UIC-DOCK-PANEL-2.6 applies consecutive commands once and in order', () => {
    const handleRef = createRef<DockPanelHandle>();
    const storage = createMemoryStorage();
    const onSelectionChange = vi.fn();
    const onExpandedChange = vi.fn();
    render(
      <UiProvider storage={storage}>
        <Panel
          handleRef={handleRef}
          defaultExpanded={false}
          persistKey="side"
          {...{ onSelectionChange, onExpandedChange }}
        />
      </UiProvider>,
    );
    act(() => {
      handleRef.current?.openPane('people');
      handleRef.current?.openPane('people');
      handleRef.current?.selectPane('files');
      handleRef.current?.close();
      handleRef.current?.close();
    });
    expect(screen.getByRole('button', { name: 'Files' })).toHaveAttribute('data-selected', 'true');
    expect(onSelectionChange.mock.calls).toEqual([['people'], ['files']]);
    expect(onExpandedChange.mock.calls).toEqual([[true], [false]]);
    expect(storage.getItem('side:selected')).toBe('"files"');
    expect(storage.getItem('side:expanded')).toBe('false');
    act(() => {
      handleRef.current?.toggle();
      handleRef.current?.toggle();
    });
    expect(onExpandedChange.mock.calls).toEqual([[true], [false], [true], [false]]);
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
  });

  it('UIC-DOCK-PANEL-2.6 batches drawer commands without changing the dock preference', async () => {
    stubSheet();
    const handleRef = createRef<DockPanelHandle>();
    const onExpandedChange = vi.fn();
    render(
      <Frame>
        <Panel overlayBelow={600} handleRef={handleRef} onExpandedChange={onExpandedChange} />
      </Frame>,
    );
    resizeFrame(500, 500);
    act(() => {
      handleRef.current?.openPane('people');
      handleRef.current?.toggle();
    });
    await settleDrawer();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'People' })).toHaveAttribute('data-selected', 'true');
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('UIC-DOCK-PANEL-2.6 selects without opening, then reveals once and persists the requested state', () => {
    const handleRef = createRef<DockPanelHandle>();
    const storage = createMemoryStorage();
    const onSelectionChange = vi.fn();
    const onExpandedChange = vi.fn();
    const { unmount } = render(
      <UiProvider storage={storage}>
        <Panel
          handleRef={handleRef}
          defaultExpanded={false}
          persistKey="side"
          onSelectionChange={onSelectionChange}
          onExpandedChange={onExpandedChange}
        />
      </UiProvider>,
    );
    act(() => handleRef.current?.openPane('locked'));
    act(() => handleRef.current?.openPane('missing'));
    act(() => handleRef.current?.selectPane('people'));
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'People' })).toHaveAttribute('data-selected', 'true');
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(storage.getItem('side:selected')).toBe('"people"');
    act(() => handleRef.current?.openPane('people'));
    act(() => handleRef.current?.openPane('people'));
    act(() => handleRef.current?.open());
    expect(screen.getByRole('tabpanel', { name: /People/ })).toBeVisible();
    expect(onSelectionChange.mock.calls).toEqual([['people']]);
    expect(onExpandedChange.mock.calls).toEqual([[true]]);
    expect(storage.getItem('side:expanded')).toBe('true');
    act(() => handleRef.current?.toggle());
    act(() => handleRef.current?.close());
    expect(onExpandedChange.mock.calls).toEqual([[true], [false]]);
    expect(storage.getItem('side:expanded')).toBe('false');
    unmount();
    expect(handleRef.current).toBeNull();
  });

  it('UIC-DOCK-PANEL-2.6 lets controlled selection and expansion decide what appears', () => {
    const handleRef = createRef<DockPanelHandle>();
    const onSelectionChange = vi.fn();
    const onExpandedChange = vi.fn();
    const props = { handleRef, onSelectionChange, onExpandedChange };
    const { rerender } = render(<Panel {...props} selectedKey="files" isExpanded={false} />);
    act(() => handleRef.current?.openPane('people'));
    expect(onSelectionChange).toHaveBeenCalledWith('people');
    expect(onExpandedChange).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
    rerender(<Panel {...props} selectedKey="people" isExpanded />);
    act(() => handleRef.current?.openPane('people'));
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
    expect(onExpandedChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('tabpanel', { name: /People/ })).toBeVisible();
  });

  it('UIC-DOCK-PANEL-2.6 UIC-DOCK-PANEL-3.6 UIC-DOCK-PANEL-4.1 respects forced collapse and keeps the drawer temporary across layout changes', async () => {
    stubSheet();
    const handleRef = createRef<DockPanelHandle>();
    const storage = createMemoryStorage();
    const onSelectionChange = vi.fn();
    const onExpandedChange = vi.fn();
    render(
      <UiProvider storage={storage}>
        <Frame>
          <Panel
            handleRef={handleRef}
            persistKey="side"
            collapseBelow={800}
            overlayBelow={600}
            onSelectionChange={onSelectionChange}
            onExpandedChange={onExpandedChange}
          />
        </Frame>
      </UiProvider>,
    );
    resizeFrame(700, 500);
    act(() => handleRef.current?.openPane('people'));
    act(() => handleRef.current?.toggle());
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
    expect(onSelectionChange).not.toHaveBeenCalled();
    resizeFrame(500, 500);
    act(() => handleRef.current?.openPane('locked'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    act(() => handleRef.current?.openPane('people'));
    await settleDrawer();
    const drawer = screen.getByRole('dialog', { name: 'People' });
    act(() => handleRef.current?.openPane('people'));
    expect(drawer).toBeVisible();
    expect(onSelectionChange.mock.calls).toEqual([['people']]);
    act(() => handleRef.current?.openPane('files'));
    expect(within(drawer).getByRole('textbox', { name: 'File filter' })).toBeVisible();
    act(() => handleRef.current?.close());
    await settleDrawer();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    act(() => handleRef.current?.open());
    await settleDrawer();
    expect(screen.getByRole('dialog', { name: 'Files' })).toBeVisible();
    resizeFrame(900, 500);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('tabpanel', { name: 'Files' })).toBeVisible();
    resizeFrame(500, 500);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(storage.getItem('side:expanded')).toBeNull();
    expect(storage.getItem('side:selected')).toBe('"files"');
  });

  it('UIC-DOCK-PANEL-1.6 keeps the rail footer out of the launcher toolbar and hands focus to the pane it opens', async () => {
    const user = userEvent.setup();
    const handleRef = createRef<DockPanelHandle>();
    const { container } = render(
      <Panel
        handleRef={handleRef}
        defaultExpanded={false}
        railFooter={
          <button type="button" onClick={() => handleRef.current?.openPane('people')}>
            Profile
          </button>
        }
      />,
    );
    const profile = screen.getByRole('button', { name: 'Profile' });
    const toolbar = screen.getByRole('toolbar');
    expect(toolbar).not.toContainElement(profile);
    expectHooksMatchSpec(container, 'DOCK-PANEL', { slots: ['rail-footer'] });
    await user.click(profile);
    expect(profile).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /People/ })).toHaveFocus();
  });
});
