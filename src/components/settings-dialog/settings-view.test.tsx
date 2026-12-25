import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type FormEvent, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { testSections, type TestValues, testValues } from '../../../test/settings-fixtures.js';
import { UiProvider } from '../../core/provider.js';
import { SettingsView, type SettingsViewProps } from './settings-view.js';

function View(props: Partial<SettingsViewProps<TestValues>>) {
  const [values, setValues] = useState(testValues);
  return (
    <SettingsView sections={testSections} values={values} onValuesChange={setValues} {...props} />
  );
}

function viewRoot() {
  return htmlElement(document.querySelector('.ui-settings-view'));
}

function treeRow(name: string) {
  return screen.getByRole('row', { name });
}

describe('SettingsView', () => {
  it('UIC-SETTINGS-DIALOG-2.1 keeps Enter in the search box from submitting the form around the view', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form aria-label="Preferences" onSubmit={onSubmit}>
        <View />
        <button type="submit">Send</button>
      </form>,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'motion{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: 'Reduce motion' })).toBeInTheDocument();
  });

  it('UIC-SETTINGS-DIALOG-1.1 UIC-SETTINGS-DIALOG-5.2 draws the search box, the section tree and the page', () => {
    const { container } = render(
      <View className="host" id="prefs" data-testid="prefs" aria-label="Preferences" />,
    );
    const view = screen.getByRole('region', { name: 'Preferences' });
    expect(view).toHaveClass('ui-settings-view', 'host');
    expect(view).toHaveAttribute('id', 'prefs');
    expect(view).toHaveAttribute('data-testid', 'prefs');
    expect(view).toHaveAttribute('data-state', 'page');
    expect(screen.getByRole('searchbox', { name: 'Search settings' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Preferences' });
    const tree = within(nav).getByRole('treegrid', { name: 'Preferences' });
    expect(tree).toHaveClass('ui-settings-view__tree');
    expect(within(tree).getByText('Device').closest('.ui-tree__section-header')).not.toBeNull();
    expectHooksMatchSpec(container, 'SETTINGS-DIALOG', {
      slots: [
        'ui-settings-view__layout',
        'ui-settings-view__search',
        'ui-settings-view__nav',
        'ui-settings-view__tree',
        'ui-settings-view__page',
        'ui-settings-view__page-header',
        'ui-settings-view__back',
        'ui-settings-view__page-title',
        'ui-settings-view__page-description',
        'ui-settings-view__page-body',
      ],
      callerAttributes: ['data-testid', 'data-setting'],
    });
  });

  it('UIC-SETTINGS-DIALOG-1.1 is named by the provider without a name of its own', () => {
    render(<View />);
    expect(screen.getByRole('region', { name: 'Settings' })).toBe(viewRoot());
  });

  it('UIC-SETTINGS-DIALOG-1.2 opens the first page, then the page of an activated row', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    render(<View onCurrentKeyChange={onCurrentKeyChange} />);
    expect(screen.getByRole('heading', { name: 'Network' })).toBeInTheDocument();
    expect(treeRow('Network')).toHaveAttribute('aria-current');

    await user.click(treeRow('About'));
    expect(screen.getByRole('heading', { name: 'About' })).toBeInTheDocument();
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('about');
    expect(treeRow('About')).toHaveAttribute('aria-current');
  });

  it('UIC-SETTINGS-DIALOG-1.2 opens the first descendant page of a section without one', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    render(<View onCurrentKeyChange={onCurrentKeyChange} />);
    await user.click(within(treeRow('Display')).getByText('Display'));
    expect(screen.getByRole('heading', { name: 'Motion' })).toBeInTheDocument();
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('motion');
    expect(treeRow('Motion')).toHaveAttribute('aria-current');
  });

  it('UIC-SETTINGS-DIALOG-1.2 follows a controlled current section', () => {
    const { rerender } = render(<View currentKey="about" />);
    expect(screen.getByRole('heading', { name: 'About' })).toBeInTheDocument();
    rerender(<View currentKey="motion" />);
    expect(screen.getByRole('heading', { name: 'Motion' })).toBeInTheDocument();
  });

  it('UIC-SETTINGS-DIALOG-2.2 lists matching settings of every page with live controls', async () => {
    const user = userEvent.setup();
    const onValuesChange = vi.fn();
    render(
      <SettingsView sections={testSections} values={testValues} onValuesChange={onValuesChange} />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'reduce');
    expect(viewRoot()).toHaveAttribute('data-state', 'results');
    expect(viewRoot()).toHaveAttribute('data-pane', 'page');
    const results = screen.getByRole('group', { name: 'Search results' });
    expect(results).toHaveClass('ui-settings-view__results');
    expect(within(results).getByRole('group', { name: 'Display › Motion' })).toBeInTheDocument();
    expect(within(results).getByText('Reduce', { selector: 'mark' })).toBeInTheDocument();
    await user.click(within(results).getByRole('checkbox', { name: 'Reduce motion' }));
    expect(onValuesChange).toHaveBeenCalledWith({ ...testValues, motion: true }, 'motion');
    const tree = screen.getByRole('treegrid', { name: 'Settings' });
    expect(within(tree).queryByRole('row', { name: 'Network' })).not.toBeInTheDocument();
    expect(within(tree).getByRole('row', { name: 'Motion' })).toBeInTheDocument();
    // A search opens every branch it leaves, so its rows offer no Expand all or Collapse all.
    await user.pointer({
      keys: '[MouseRight]',
      target: within(tree).getByRole('row', { name: 'Motion' }),
    });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('UIC-SETTINGS-DIALOG-2.2 empties the query when a tree row opens its page', async () => {
    const user = userEvent.setup();
    const onQueryChange = vi.fn();
    render(<View defaultQuery="reduce" onQueryChange={onQueryChange} />);
    await user.click(treeRow('Motion'));
    expect(onQueryChange).toHaveBeenLastCalledWith('');
    expect(viewRoot()).toHaveAttribute('data-state', 'page');
    expect(screen.getByRole('heading', { name: 'Motion' })).toBeInTheDocument();
  });

  it('UIC-SETTINGS-DIALOG-2.2 says nothing matches and clears the query from the notice', async () => {
    const user = userEvent.setup();
    render(<View defaultQuery="quince" />);
    expect(viewRoot()).toHaveAttribute('data-state', 'no-results');
    expect(screen.queryByRole('treegrid')).not.toBeInTheDocument();
    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent('No settings match “quince”.');
    await user.click(within(notice).getByRole('button', { name: 'Clear search' }));
    const input = screen.getByRole('searchbox', { name: 'Search settings' });
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    expect(viewRoot()).toHaveAttribute('data-state', 'page');
  });

  it('UIC-SETTINGS-DIALOG-2.2 reads the notice out in a region the results already had', async () => {
    const user = userEvent.setup();
    render(<View defaultQuery="reduc" />);
    const [status] = screen.getAllByRole('status');
    expect(status).toBeEmptyDOMElement();
    await user.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'zz');
    expect(status).toHaveTextContent('No settings match “reduczz”.');
  });

  it('UIC-SETTINGS-DIALOG-2.2 shows the caller notice for a query nothing matches', () => {
    render(<View defaultQuery="quince" emptyState="Try another word" />);
    expect(htmlElement(document.querySelector('.ui-settings-view__empty'))).toHaveTextContent(
      'Try another word',
    );
  });

  it('UIC-SETTINGS-DIALOG-5.1 shows the page after a row is activated and returns with Back', async () => {
    const user = userEvent.setup();
    render(<View />);
    expect(viewRoot()).toHaveAttribute('data-pane', 'nav');
    await user.click(treeRow('About'));
    expect(viewRoot()).toHaveAttribute('data-pane', 'page');
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(viewRoot()).toHaveAttribute('data-pane', 'nav');
    await waitFor(() => expect(treeRow('About')).toHaveFocus());
  });

  it.each([
    ['en-US', 'chevron-left'],
    ['he-IL', 'chevron-right'],
  ])('UIC-SETTINGS-DIALOG-5.1 points Back the way the text reads in %s', (locale, glyph) => {
    render(
      <UiProvider locale={locale}>
        <View />
      </UiProvider>,
    );
    const back = htmlElement(document.querySelector('.ui-settings-view__back'));
    expect(back.querySelector(`[data-glyph="${glyph}"]`)).toBeInTheDocument();
  });

  it('UIC-SETTINGS-DIALOG-5.1 moves focus to the page heading when opening a page hides the tree', async () => {
    const user = userEvent.setup();
    render(
      <>
        <style>{'.ui-settings-view[data-pane="page"] nav { display: none; }'}</style>
        <View />
      </>,
    );
    await user.click(treeRow('Network'));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(treeRow('Network')).toHaveFocus());
    await user.keyboard('{End}{Enter}');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'About' })).toHaveFocus());
  });

  it('UIC-SETTINGS-DIALOG-5.1 leaves focus in a tree that stays beside the page', async () => {
    const user = userEvent.setup();
    render(<View />);
    await user.click(treeRow('Network'));
    await user.keyboard('{End}{Enter}');
    expect(screen.getByRole('heading', { name: 'About' })).toBeInTheDocument();
    await act(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(resolve);
        }),
    );
    expect(treeRow('About')).toHaveFocus();
  });

  it('UIC-SETTINGS-DIALOG-1.2 opens the branches above a section the host selects', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<View currentKey="network" />);
    await user.click(treeRow('Network'));
    await user.keyboard('{ArrowDown}{ArrowLeft}');
    expect(treeRow('Display')).toHaveAttribute('aria-expanded', 'false');
    rerender(<View currentKey="motion" />);
    expect(treeRow('Display')).toHaveAttribute('aria-expanded', 'true');
    expect(treeRow('Motion')).toHaveAttribute('aria-current');
  });

  it('UIC-SETTINGS-DIALOG-1.2 starts the branches of sections that load later expanded', () => {
    const { rerender } = render(<View sections={[]} />);
    rerender(<View sections={testSections} />);
    expect(treeRow('Display')).toHaveAttribute('aria-expanded', 'true');
  });
});
