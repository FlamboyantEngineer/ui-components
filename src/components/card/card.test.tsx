import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { expectRowMenuReturnsFocus, RowMenuButton } from '../../../test/menu-fixtures.js';
import { keysOf } from '../../../test/selection.js';
import type { Key, Selection } from '../../core/props.js';
import { type UiLinkProps, UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Button } from '../button/button.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { Portal } from '../portal/portal.js';
import { Card } from './card.js';
import { CardGrid, CardGridItem, type CardGridProps } from './card-grid.js';
import {
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CardTitleAction,
} from './card-parts.js';

const cities = [
  { id: 'lisbon', name: 'Lisbon' },
  { id: 'oslo', name: 'Oslo' },
  { id: 'nairobi', name: 'Nairobi' },
];

function drawTown({ id }: { id: string }) {
  return (
    <CardGridItem textValue={id}>
      <Card title={id} role="group" />
    </CardGridItem>
  );
}

function row(name: string) {
  return screen.getByRole('row', { name });
}

describe('Card', () => {
  it('UIC-CARD-1.1 renders a section with header, body and footer parts', () => {
    const { container } = render(
      <Card title="Profile" footer={<small>Updated today</small>}>
        <p>Body content</p>
      </Card>,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root.tagName).toBe('SECTION');
    const [header, body, footer] = Array.from(root.children);
    expect(header?.tagName).toBe('HEADER');
    expect(header).toHaveClass('ui-card__header');
    expect(body).toHaveClass('ui-card__body');
    expect(body).toHaveTextContent('Body content');
    expect(footer?.tagName).toBe('FOOTER');
    expect(footer).toHaveClass('ui-card__footer');
    expectHooksMatchSpec(container, 'CARD', { slots: ['header', 'title', 'body', 'footer'] });
  });

  it('UIC-CARD-1.1 renders no header or footer without their content', () => {
    const { container } = render(<Card>Only body</Card>);
    expect(container.querySelector('header, footer')).toBeNull();
    expect(container.querySelector('.ui-card__body')).toHaveTextContent('Only body');
    expectHooksMatchSpec(container, 'CARD', { slots: ['body'] });
  });

  it('UIC-CARD-1.2 composes a title block with description and actions', () => {
    const { container } = render(
      <Card
        title="Notifications"
        description="Choose what reaches your inbox."
        actions={<button type="button">Reset</button>}
        footer="Saved automatically"
      >
        Body
      </Card>,
    );
    const header = htmlElement(container.querySelector('.ui-card__header'));
    const [heading, actions] = Array.from(header.children);
    expect(heading).toHaveClass('ui-card__heading');
    const title = screen.getByRole('heading', { level: 3, name: 'Notifications' });
    expect(title).toHaveClass('ui-card__title');
    expect(title.parentElement).toBe(heading);
    expect(heading?.querySelector('.ui-card__description')).toHaveTextContent(
      'Choose what reaches your inbox.',
    );
    expect(actions).toHaveClass('ui-card__actions');
    expect(actions).toContainElement(screen.getByRole('button', { name: 'Reset' }));
    expectHooksMatchSpec(container, 'CARD', {
      slots: ['header', 'heading', 'title', 'description', 'actions', 'body', 'footer'],
    });
  });

  it('UIC-CARD-1.2 omits empty parts, honours the heading level and lets a custom header win', () => {
    const { container, rerender } = render(
      <Card title="Orders" description="" actions={null} headingLevel={2}>
        Body
      </Card>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Orders' })).toBeInTheDocument();
    expect(container.querySelector('.ui-card__description, .ui-card__actions')).toBeNull();

    rerender(<Card actions={<button type="button">Add</button>}>Body</Card>);
    expect(container.querySelector('.ui-card__heading')).toBeNull();
    expect(container.querySelector('.ui-card__actions')).toContainElement(
      screen.getByRole('button', { name: 'Add' }),
    );

    rerender(
      <Card header={<h3>Custom</h3>} title="Ignored" actions={<button type="button">X</button>}>
        Body
      </Card>,
    );
    expect(container.querySelector('.ui-card__header')).toHaveTextContent('Custom');
    expect(container).not.toHaveTextContent(/Ignored/);
    expect(container.querySelector('.ui-card__title, .ui-card__actions')).toBeNull();
    expect(container.firstElementChild).not.toHaveAttribute('aria-labelledby');
  });

  it('UIC-CARD-1.4 UIC-COMPOSITION-3.1 names a card by the CardTitle of a custom header', () => {
    const { container } = render(
      <Card
        headingLevel={2}
        header={
          <>
            <CardTitle data-probe="title">Garden plan</CardTitle>
            <h4>Spring</h4>
          </>
        }
      >
        Body
      </Card>,
    );
    const region = screen.getByRole('region', { name: 'Garden plan' });
    const title = screen.getByRole('heading', { level: 2, name: 'Garden plan' });
    expect(title).toHaveClass('ui-card__title');
    expect(title).toHaveAttribute('data-probe', 'title');
    expect(region).toHaveAttribute('aria-labelledby', title.id);
    expect(screen.getByRole('heading', { name: 'Spring' })).not.toHaveAttribute('id');
    expectHooksMatchSpec(container, 'CARD', {
      slots: ['header', 'title', 'body'],
      callerAttributes: ['data-probe'],
    });
  });

  it('UIC-CARD-1.4 UIC-COMPOSITION-3.1 leaves a card without CardTitle unnamed', () => {
    const { rerender } = render(<Card header={<strong>Seed list</strong>}>Body</Card>);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(document.querySelector('section')).not.toHaveAttribute('aria-labelledby');

    rerender(
      <Card header={<CardTitle>Seed list</CardTitle>} aria-label="Seeds">
        Body
      </Card>,
    );
    expect(screen.getByRole('region', { name: 'Seeds' })).not.toHaveAttribute('aria-labelledby');
  });

  it('UIC-COMPOSITION-3.1 renders a part outside its component without the component props', () => {
    render(
      <>
        <CardTitle className="own">Loose title</CardTitle>
        <CardTitleAction>Loose action</CardTitleAction>
      </>,
    );
    const title = screen.getByRole('heading', { name: 'Loose title' });
    expect(title.tagName).toBe('H3');
    expect(title).toHaveClass('own', { exact: true });
    expect(title).not.toHaveAttribute('id');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Loose action')).not.toHaveClass('ui-card__action');
  });

  it('UIC-CARD-1.3 names a titled card by its heading with a unique, stable id', () => {
    const { container, rerender } = render(
      <>
        <Card title="Billing" description="Monthly plan">
          Body
        </Card>
        <Card title="Billing">Body</Card>
      </>,
    );
    const [first, second] = screen.getAllByRole('region', { name: 'Billing' });
    const firstId = first?.getAttribute('aria-labelledby');
    expect(firstId).toBe(first?.querySelector('.ui-card__title')?.id);
    expect(firstId).not.toBe(second?.getAttribute('aria-labelledby'));

    rerender(
      <>
        <Card title="Billing and plan" description="Monthly plan">
          Body
        </Card>
        <Card title="Billing">Body</Card>
      </>,
    );
    const renamed = screen.getByRole('region', { name: 'Billing and plan' });
    expect(renamed).toBe(first);
    expect(renamed).toHaveAttribute('aria-labelledby', firstId);
    expectHooksMatchSpec(container, 'CARD');
  });

  it('UIC-CARD-1.3 lets caller names and roles pass through and takes no focus', () => {
    const { container, rerender } = render(
      <Card title="Ignored name" aria-label="Region label" role="listitem">
        Body
      </Card>,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root).toHaveAttribute('aria-label', 'Region label');
    expect(root).not.toHaveAttribute('aria-labelledby');
    expect(root).toHaveAttribute('role', 'listitem');
    expect(root).not.toHaveAttribute('tabindex');

    rerender(<Card aria-labelledby="external">Body</Card>);
    expect(container.firstElementChild).toHaveAttribute('aria-labelledby', 'external');
  });

  it('UIC-CARD-2.1 UIC-CARD-2.2 publishes variant and density with defaults', () => {
    const { container, rerender } = render(<Card>Body</Card>);
    expect(container.firstElementChild).toHaveAttribute('data-variant', 'default');
    expect(container.firstElementChild).toHaveAttribute('data-density', 'default');
    for (const variant of ['default', 'panel'] as const) {
      for (const density of ['default', 'comfortable', 'compact', 'tight'] as const) {
        rerender(
          <Card variant={variant} density={density} title="Title" footer="Footer">
            Body
          </Card>,
        );
        expect(container.firstElementChild).toHaveAttribute('data-variant', variant);
        expect(container.firstElementChild).toHaveAttribute('data-density', density);
        expectHooksMatchSpec(container, 'CARD', { slots: ['header', 'body', 'footer'] });
      }
    }
  });

  it('UIC-CARD-2.6 publishes the size, md when unset', () => {
    const { container, rerender } = render(<Card title="Title">Body</Card>);
    expect(container.firstElementChild).toHaveAttribute('data-size', 'md');
    rerender(
      <Card title="Title" size="sm">
        Body
      </Card>,
    );
    expect(container.firstElementChild).toHaveAttribute('data-size', 'sm');
    expectHooksMatchSpec(container, 'CARD', { slots: ['header', 'body'] });
  });

  it('UIC-CARD-2.3 publishes the selected state only while selected', () => {
    const { container, rerender } = render(<Card>Body</Card>);
    expect(container.firstElementChild).not.toHaveAttribute('data-selected');
    rerender(<Card isSelected>Body</Card>);
    expect(container.firstElementChild).toHaveAttribute('data-selected', 'true');
    for (const state of ['data-disabled', 'data-pending', 'data-invalid']) {
      expect(container.firstElementChild).not.toHaveAttribute(state);
    }
    expectHooksMatchSpec(container, 'CARD');
  });

  it('UIC-CARD-2.4 publishes the layout options', () => {
    const { container, rerender } = render(<Card>Body</Card>);
    for (const attribute of ['data-interactive', 'data-flush', 'data-fill', 'data-full-width']) {
      expect(container.firstElementChild).not.toHaveAttribute(attribute);
    }
    rerender(
      <Card interactive flush fill fullWidth>
        Body
      </Card>,
    );
    for (const attribute of ['data-interactive', 'data-flush', 'data-fill', 'data-full-width']) {
      expect(container.firstElementChild).toHaveAttribute(attribute, 'true');
    }
    expectHooksMatchSpec(container, 'CARD');
  });

  it('UIC-CARD-2.5 appends the caller class and forwards id, visibility and data attributes', () => {
    const { container } = render(
      <Card className="caller" id="card-1" hidden data-testid="probe" data-variant="caller">
        Body
      </Card>,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root).toHaveClass('ui-card', 'caller');
    expect(root).toHaveAttribute('id', 'card-1');
    expect(root).toHaveAttribute('data-testid', 'probe');
    expect(root).toHaveAttribute('data-variant', 'default');
    expect(root.hidden).toBe(true);
    expectHooksMatchSpec(container, 'CARD');
  });

  it('UIC-CARD-2.5 forwards no prop the card takes itself to its root', () => {
    const { container } = render(
      <Card
        title="Plan"
        summary="Short"
        abbreviation="PL"
        meta="Today"
        leading="★"
        isCollapsible
        defaultExpanded
        isToggleDisabled
        onExpandedChange={() => {}}
        presentationSteps={{ compact: { width: 200 } }}
        headingLevel={3}
        flush
        fill
        fullWidth
      >
        Body
      </Card>,
    );
    const root = htmlElement(container.firstElementChild);
    const names = root.getAttributeNames().filter((name) => !name.startsWith('data-'));
    expect(names.sort()).toEqual(['aria-labelledby', 'class']);
  });

  it('UIC-CARD-3.1 adds noopener and noreferrer to the caller rel of a new-tab link', () => {
    render(
      <Card title="Porto" href="#porto" target="_blank" rel="nofollow">
        Body
      </Card>,
    );
    expect(screen.getByRole('link', { name: 'Porto' })).toHaveAttribute(
      'rel',
      'nofollow noopener noreferrer',
    );
  });

  it('UIC-CARD-3.1 makes the title a link or a button that names the action', async () => {
    const onAction = vi.fn();
    const { container, rerender } = render(
      <Card title="Lisbon" description="Seven hills" href="#lisbon" target="_blank">
        Body
      </Card>,
    );
    const region = screen.getByRole('region', { name: 'Lisbon' });
    const link = within(region).getByRole('link', { name: 'Lisbon' });
    expect(link).toHaveClass('ui-card__action');
    expect(link.parentElement).toHaveClass('ui-card__title');
    expect(link).toHaveAttribute('href', '#lisbon');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(region).toHaveAttribute('data-interactive', 'true');
    expect(region).not.toHaveAttribute('tabindex');
    expectHooksMatchSpec(container, 'CARD', { slots: ['header', 'title', 'action', 'body'] });

    rerender(
      <Card title="Lisbon" onAction={onAction}>
        Body
      </Card>,
    );
    const button = screen.getByRole('button', { name: 'Lisbon' });
    expect(button).toHaveClass('ui-card__action');
    await userEvent.click(button);
    button.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onAction).toHaveBeenCalledTimes(3);

    rerender(
      <Card title="Lisbon" href="#lisbon" rel="external" onAction={onAction}>
        Body
      </Card>,
    );
    const followed = screen.getByRole('link', { name: 'Lisbon' });
    expect(followed).toHaveAttribute('rel', 'external');
    await userEvent.click(followed);
    expect(onAction).toHaveBeenCalledTimes(4);
  });

  it('UIC-CARD-3.2 forwards clicks on the card to its action but not from inner controls or selections', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onInner = vi.fn();
    render(
      <Card
        title="Oslo"
        onAction={onAction}
        footer={
          <button type="button" onClick={onInner}>
            Share
          </button>
        }
      >
        <p>Fjords and forests</p>
        <a href="#map">Map</a>
      </Card>,
    );
    await user.click(screen.getByText('Fjords and forests'));
    expect(onAction).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(onInner).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('link', { name: 'Map' }));
    expect(onAction).toHaveBeenCalledTimes(1);

    const text = screen.getByText('Fjords and forests');
    // Drag across the text to select it; the click that ends the drag is not an activation.
    await user.pointer([
      { keys: '[MouseLeft>]', target: text, offset: 0 },
      { offset: 6 },
      { keys: '[/MouseLeft]' },
    ]);
    expect(document.getSelection()?.toString()).toBe('Fjords');
    expect(onAction).toHaveBeenCalledTimes(1);
    document.getSelection()?.removeAllRanges();
    text.addEventListener('click', (event) => event.preventDefault(), { once: true });
    await user.click(text);
    expect(onAction).toHaveBeenCalledTimes(1);
    await user.click(text);
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it('UIC-CARD-3.2 leaves clicks in content portalled out of the card alone', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <Card
        title="Trip"
        onAction={onAction}
        actions={
          <PopoverTrigger>
            <Button>Details</Button>
            <Popover title="Details">Two hours along the water</Popover>
          </PopoverTrigger>
        }
      >
        Body
        <Portal>
          <p>Harbour notes</p>
        </Portal>
      </Card>,
    );
    await user.click(screen.getByText('Harbour notes'));
    expect(onAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Details' }));
    await user.click(await screen.findByText('Two hours along the water'));
    expect(onAction).not.toHaveBeenCalled();
  });

  it('UIC-CARD-3.2 repeats the modifier keys of a click on a link card', async () => {
    const user = userEvent.setup();
    const clicks: Array<{ ctrlKey: boolean; shiftKey: boolean }> = [];
    const renderLink = ({ onClick, ...props }: UiLinkProps) => (
      <a
        {...props}
        onClick={(event) => {
          event.preventDefault();
          clicks.push({ ctrlKey: event.ctrlKey, shiftKey: event.shiftKey });
          onClick?.(event);
        }}
      />
    );
    render(
      <UiProvider renderLink={renderLink}>
        <Card title="Nairobi" href="/cities/nairobi">
          <p>Savanna city</p>
        </Card>
      </UiProvider>,
    );
    await user.keyboard('{Control>}');
    await user.click(screen.getByText('Savanna city'));
    await user.keyboard('{/Control}{Shift>}');
    await user.click(screen.getByText('Savanna city'));
    await user.keyboard('{/Shift}');
    expect(clicks).toEqual([
      { ctrlKey: true, shiftKey: false },
      { ctrlKey: false, shiftKey: true },
    ]);
  });

  it('UIC-CARD-3.3 UIC-COMPOSITION-3.1 draws the CardTitleAction of a custom header as the card action', async () => {
    const onAction = vi.fn();
    const { container, rerender } = render(
      <Card
        href="#garden"
        header={
          <>
            <CardTitle>
              <CardTitleAction>Garden plan</CardTitleAction>
            </CardTitle>
            <button type="button">Menu</button>
          </>
        }
      >
        Body
      </Card>,
    );
    const link = screen.getByRole('link', { name: 'Garden plan' });
    expect(link).toHaveClass('ui-card__action');
    expect(link).toHaveAttribute('href', '#garden');
    expect(screen.getByRole('button', { name: 'Menu' })).not.toHaveClass('ui-card__action');
    expect(screen.getByRole('region', { name: 'Garden plan' })).toBeInTheDocument();
    expectHooksMatchSpec(container, 'CARD', { slots: ['header', 'title', 'action', 'body'] });

    rerender(
      <Card
        onAction={onAction}
        header={<CardTitleAction aria-label="Open the seed list">Seeds</CardTitleAction>}
      >
        <p>Twelve packets</p>
      </Card>,
    );
    await userEvent.click(screen.getByText('Twelve packets'));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Open the seed list' })).toHaveClass(
      'ui-card__action',
    );
  });

  it('UIC-CARD-4.1 renders media as the first part', () => {
    const { container, rerender } = render(
      <Card title="Harbour" media={<img src="harbour.jpg" alt="Boats at dawn" />}>
        Body
      </Card>,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root.firstElementChild).toHaveClass('ui-card__media');
    expect(root.firstElementChild?.nextElementSibling).toHaveClass('ui-card__header');
    expect(screen.getByRole('img', { name: 'Boats at dawn' }).parentElement).toBe(
      root.firstElementChild,
    );
    expectHooksMatchSpec(container, 'CARD', { slots: ['media', 'header', 'body'] });
    rerender(<Card media={null}>Body</Card>);
    expect(container.querySelector('.ui-card__media')).toBeNull();
  });

  it('UIC-CARD-4.2 replaces the body with a decorative skeleton while loading', () => {
    const { container, rerender } = render(
      <Card title="Weather" footer="Updated hourly" isLoading>
        <p>Sunny</p>
      </Card>,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root).toHaveAttribute('data-loading', 'true');
    expect(root).toHaveAttribute('aria-busy', 'true');
    const skeleton = root.querySelector('.ui-card__body > .ui-card__skeleton');
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    expect(skeleton).toHaveClass('ui-skeleton');
    expect(skeleton).toHaveAttribute('data-loading', 'true');
    expect(root).not.toHaveTextContent('Sunny');
    expect(root.querySelector('.ui-card__footer')).toHaveTextContent('Updated hourly');
    expectHooksMatchSpec(container, 'CARD', { slots: ['header', 'body', 'skeleton', 'footer'] });
    rerender(
      <Card title="Weather" footer="Updated hourly">
        <p>Sunny</p>
      </Card>,
    );
    expect(root).not.toHaveAttribute('data-loading');
    expect(root).not.toHaveAttribute('aria-busy');
    expect(root).toHaveTextContent('Sunny');
  });
});

const isSelected = (name: string) =>
  screen.getByRole('row', { name }).getAttribute('data-selected') === 'true';

const toggle = (name: string) => within(screen.getByRole('row', { name })).getByRole('checkbox');

describe('CardGrid', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('UIC-CARD-5.1 renders a labelled grid of card items', async () => {
    const { container } = render(
      <CardGrid aria-label="Cities" items={cities}>
        {(city) => (
          <CardGridItem textValue={city.name}>
            <Card title={city.name} role="group">
              Body
            </Card>
          </CardGridItem>
        )}
      </CardGrid>,
    );
    const grid = screen.getByRole('grid', { name: 'Cities' });
    expect(grid).toHaveClass('ui-card-grid');
    expect(grid).toHaveAttribute('data-layout', 'grid');
    const rows = within(grid).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveClass('ui-card-grid-item');
    expect(within(htmlElement(rows[0])).getByRole('group', { name: 'Lisbon' })).toHaveClass(
      'ui-card',
    );
    await userEvent.tab();
    expect(rows[0]).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(rows[2]).toHaveFocus();
    await userEvent.keyboard('o');
    expect(rows[1]).toHaveFocus();
    expectHooksMatchSpec(container, 'CARD');
  });

  it('UIC-CARD-5.2 draws the empty state and a loading item while more cards load', () => {
    const onLoadMore = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    const { container, rerender } = render(
      <CardGrid aria-label="Cities" items={[]} emptyState={'No cities'} />,
    );
    expect(screen.getByRole('grid')).toHaveAttribute('data-empty', 'true');
    expect(screen.getByRole('grid')).toHaveTextContent('No cities');
    rerender(
      <CardGrid aria-label="Cities" loadingState="loadingMore" onLoadMore={onLoadMore}>
        <CardGridItem id="lisbon" textValue="Lisbon">
          <Card title="Lisbon" role="group" />
        </CardGridItem>
      </CardGrid>,
    );
    const loader = container.querySelector('.ui-card-grid__loader');
    expect(within(htmlElement(loader)).getByRole('status')).toHaveTextContent('Loading');
    expectHooksMatchSpec(container, 'CARD', { slots: ['loader'] });
  });

  it('UIC-CARD-5.2 UIC-COLLECTIONS-1.2 draws the loading item alone while an empty grid loads more', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    const { container } = render(
      <CardGrid
        aria-label="Cities"
        items={[]}
        emptyState="No cities"
        loadingState="loadingMore"
        onLoadMore={() => {}}
      />,
    );
    expect(screen.getByRole('grid')).not.toHaveTextContent('No cities');
    const loader = container.querySelector('.ui-card-grid__loader');
    expect(within(htmlElement(loader)).getByRole('status')).toHaveTextContent('Loading');
  });

  describe('with keys the host changes in place', () => {
    type KeysGridProps = Pick<
      CardGridProps<{ id: string }>,
      'selectedKeys' | 'disabledKeys' | 'virtualized' | 'onSelectionChange'
    >;
    const towns = ['Lisbon', 'Nairobi', 'Oslo', 'Quito'].map((id) => ({ id }));
    const grid = (props: KeysGridProps) => (
      <CardGrid aria-label="Cities" items={towns} selectionMode="multiple" {...props}>
        {drawTown}
      </CardGrid>
    );
    const selected = () =>
      towns.flatMap(({ id }) => (row(id).getAttribute('aria-selected') === 'true' ? [id] : []));

    it('UIC-CARD-5.3 UIC-COMPOSITION-4.1 rereads the same selected and disabled sets', () => {
      const selectedKeys = new Set(['Nairobi']);
      const disabledKeys = new Set(['Oslo']);
      const { rerender } = render(grid({ selectedKeys, disabledKeys }));
      expect(selected()).toEqual(['Nairobi']);
      expect(row('Oslo')).toHaveAttribute('aria-disabled', 'true');
      selectedKeys.delete('Nairobi');
      selectedKeys.add('Lisbon');
      disabledKeys.delete('Oslo');
      disabledKeys.add('Quito');
      rerender(grid({ selectedKeys, disabledKeys }));
      expect(selected()).toEqual(['Lisbon']);
      expect(row('Oslo')).not.toHaveAttribute('aria-disabled', 'true');
      expect(row('Quito')).toHaveAttribute('aria-disabled', 'true');
    });

    it('UIC-CARD-5.3 UIC-COMPOSITION-4.1 keeps a one-shot iterator across virtualization', () => {
      const selectedKeys = ['Nairobi'].values();
      const { rerender } = render(grid({ selectedKeys }));
      rerender(grid({ selectedKeys, virtualized: true }));
      rerender(grid({ selectedKeys, virtualized: false }));
      expect(row('Nairobi')).toHaveAttribute('aria-selected', 'true');
    });

    it('UIC-CARD-5.3 extends a range from the anchor of the selection the grid reported', async () => {
      const user = userEvent.setup();
      let selectedKeys: Selection = new Set<Key>();
      const show = () =>
        grid({
          selectedKeys,
          onSelectionChange: (keys) => {
            selectedKeys = keys;
          },
        });
      const { rerender } = render(show());
      await user.click(row('Nairobi'));
      rerender(show());
      rerender(show());
      await user.keyboard('{Shift>}');
      await user.click(row('Quito'));
      await user.keyboard('{/Shift}');
      rerender(show());
      expect(selected()).toEqual(['Nairobi', 'Oslo', 'Quito']);
    });
  });

  it('UIC-CARD-5.2 asks for more cards only while none are loading', () => {
    // An observer that reports the loader in view as soon as it watches it.
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private readonly report: (entries: { isIntersecting: boolean }[]) => void) {}
        observe() {
          this.report([{ isIntersecting: true }]);
        }
        disconnect() {}
      },
    );
    const onLoadMore = vi.fn();
    const grid = (isLoading: boolean, count: number) => (
      <CardGrid
        aria-label="Cities"
        loadingState={isLoading ? 'loadingMore' : undefined}
        onLoadMore={onLoadMore}
      >
        {['Lisbon', 'Oslo', 'Quito'].slice(0, count).map((name) => (
          <CardGridItem key={name} id={name} textValue={name}>
            <Card title={name} role="group" />
          </CardGridItem>
        ))}
      </CardGrid>
    );
    const { rerender } = render(grid(true, 1));
    rerender(grid(true, 2));
    expect(onLoadMore).not.toHaveBeenCalled();
    rerender(grid(false, 3));
    expect(onLoadMore).toHaveBeenCalled();
  });

  // Laying out a virtual grid in jsdom is slow on a busy machine.
  it('UIC-CARD-5.2 renders only the cards in view when virtualized', { timeout: 15_000 }, () => {
    const sizes = { clientWidth: 600, clientHeight: 300 };
    for (const [name, value] of Object.entries(sizes)) {
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
    }
    const many = Array.from({ length: 300 }, (_, index) => ({ id: index, name: `City ${index}` }));
    try {
      render(
        <CardGrid
          aria-label="Many"
          items={many}
          virtualized
          minItemSize={{ width: 180, height: 100 }}
        >
          {(city) => (
            <CardGridItem textValue={city.name}>
              <Card title={city.name} role="group" />
            </CardGridItem>
          )}
        </CardGrid>,
      );
      const rows = screen.getAllByRole('row');
      expect(rows.length).toBeGreaterThan(3);
      expect(rows.length).toBeLessThan(many.length / 2);
    } finally {
      for (const name of Object.keys(sizes)) Reflect.deleteProperty(HTMLElement.prototype, name);
    }
  });

  it(
    'UIC-CARD-5.3 keeps the selection and the focused card when the grid changes layout or virtualization',
    { timeout: 20_000 },
    async () => {
      const sizes = { clientWidth: 600, clientHeight: 300 };
      for (const [name, value] of Object.entries(sizes)) {
        Object.defineProperty(HTMLElement.prototype, name, {
          configurable: true,
          get: () => value,
        });
      }
      const onSelectionChange = vi.fn();
      const grid = (options: { virtualized?: boolean; layout?: 'grid' | 'waterfall' }) => (
        <CardGrid
          aria-label="Cities"
          items={cities}
          selectionMode="multiple"
          defaultSelectedKeys={['lisbon']}
          onSelectionChange={onSelectionChange}
          {...options}
        >
          {(city) => (
            <CardGridItem textValue={city.name}>
              <Card title={city.name} role="group" />
            </CardGridItem>
          )}
        </CardGrid>
      );
      try {
        const user = userEvent.setup();
        const { rerender } = render(grid({}));
        await user.click(toggle('Lisbon'));
        await user.click(toggle('Oslo'));
        expect([isSelected('Lisbon'), isSelected('Oslo')]).toEqual([false, true]);
        const notified = onSelectionChange.mock.calls.length;

        for (const options of [{ virtualized: true }, { layout: 'waterfall' as const }, {}]) {
          rerender(grid(options));
          expect([isSelected('Lisbon'), isSelected('Oslo')]).toEqual([false, true]);
          // The card's checkbox held focus, so it takes it again, not the card around it.
          await waitFor(() => expect(toggle('Oslo')).toHaveFocus());
        }
        expect(onSelectionChange).toHaveBeenCalledTimes(notified);

        // Focus moved out of the grid stays where it went.
        const outside = document.createElement('button');
        document.body.append(outside);
        outside.focus();
        rerender(grid({ virtualized: true }));
        expect(outside).toHaveFocus();
        outside.remove();
      } finally {
        for (const name of Object.keys(sizes)) Reflect.deleteProperty(HTMLElement.prototype, name);
      }
    },
  );

  it('UIC-CARD-5.3 follows controlled selection across virtualization without reporting changes', () => {
    const onSelectionChange = vi.fn();
    const grid = (virtualized: boolean) => (
      <CardGrid
        aria-label="Cities"
        items={cities}
        selectionMode="multiple"
        selectedKeys={['nairobi']}
        onSelectionChange={onSelectionChange}
        virtualized={virtualized}
      >
        {(city) => (
          <CardGridItem textValue={city.name}>
            <Card title={city.name} role="group" />
          </CardGridItem>
        )}
      </CardGrid>
    );
    const { rerender } = render(grid(false));
    rerender(grid(true));
    rerender(grid(false));
    expect(screen.getByRole('row', { name: 'Nairobi' })).toHaveAttribute('data-selected', 'true');
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('UIC-CARD-5.3 UIC-CARD-6.3 draws the selection checkbox at the start of the card header row', async () => {
    const onSelectionChange = vi.fn<(keys: Selection) => void>();
    render(
      <CardGrid aria-label="Cities" selectionMode="multiple" onSelectionChange={onSelectionChange}>
        <CardGridItem id="oslo" textValue="Oslo">
          <Card title="Oslo" role="group" isCollapsible actions={<Button>Visit</Button>}>
            <Card title="Old town" role="group">
              Streets
            </Card>
          </Card>
        </CardGridItem>
        <CardGridItem id="lima" textValue="Lima">
          <p>Lima, plain content</p>
        </CardGridItem>
      </CardGrid>,
    );
    const [oslo, lima] = screen.getAllByRole('row');
    const checkbox = within(htmlElement(oslo)).getByRole('checkbox');
    const header = checkbox.closest('.ui-card-grid-item__checkbox')?.parentElement;
    expect(header).toHaveClass('ui-card__header');
    expect(header?.firstElementChild).toBe(checkbox.closest('.ui-card-grid-item__checkbox'));
    expect(within(htmlElement(oslo)).getAllByRole('checkbox')).toHaveLength(1);
    expect(
      within(screen.getByRole('group', { name: 'Old town' })).queryByRole('checkbox'),
    ).not.toBeInTheDocument();
    const plain = within(htmlElement(lima)).getByRole('checkbox');
    expect(plain.closest('.ui-card__header')).toBeNull();
    expect(plain.closest('.ui-card-grid-item__checkbox')).not.toBeNull();

    await userEvent.click(checkbox);
    expect(keysOf(requireDefined(onSelectionChange.mock.lastCall)[0])).toEqual(['oslo']);
    await userEvent.click(screen.getByRole('button', { name: 'Details Oslo' }));
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
  });

  it('UIC-CARD-5.3 selects cards with toggles and hands the state to each card', async () => {
    const onSelectionChange = vi.fn<(keys: Selection) => void>();
    const { container, rerender } = render(
      <CardGrid
        aria-label="Cities"
        items={cities}
        selectionMode="multiple"
        defaultSelectedKeys={['oslo']}
        onSelectionChange={onSelectionChange}
      >
        {(city) => (
          <CardGridItem textValue={city.name}>
            {({ isSelected }) => (
              <Card title={city.name} role="group" isSelected={isSelected}>
                Body
              </Card>
            )}
          </CardGridItem>
        )}
      </CardGrid>,
    );
    const rows = screen.getAllByRole('row');
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(3);
    expect(checkboxes[0]?.closest('.ui-card-grid-item__checkbox')).not.toBeNull();
    expect(rows[1]).toHaveAttribute('data-selected', 'true');
    expect(rows[1]?.querySelector('.ui-card')).toHaveAttribute('data-selected', 'true');
    expectHooksMatchSpec(container, 'CARD', { slots: ['checkbox'] });

    const selected = () =>
      keysOf(requireDefined(onSelectionChange.mock.lastCall)[0]).map(String).sort();
    await userEvent.click(htmlElement(checkboxes[0]));
    expect(selected()).toEqual(['lisbon', 'oslo']);
    expect(rows[0]?.querySelector('.ui-card')).toHaveAttribute('data-selected', 'true');
    act(() => htmlElement(rows[2]).focus());
    await userEvent.keyboard(' ');
    expect(selected()).toEqual(['lisbon', 'nairobi', 'oslo']);

    rerender(
      <CardGrid
        aria-label="Cities"
        items={cities}
        selectionMode="single"
        selectionBehavior="replace"
      >
        {(city) => (
          <CardGridItem textValue={city.name}>
            <Card title={city.name} role="group" />
          </CardGridItem>
        )}
      </CardGrid>,
    );
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('UIC-CARD-5.4 returns focus to a control in a card as its menu closes', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <CardGrid aria-label="Cities" onAction={onAction}>
        <CardGridItem id="lima" textValue="Lima">
          <Card title="Lima" role="group">
            <RowMenuButton label="More for Lima" />
          </Card>
        </CardGridItem>
      </CardGrid>,
    );
    await expectRowMenuReturnsFocus(user, 'More for Lima', async () => {
      act(() => screen.getByRole('row', { name: 'Lima' }).focus());
      await user.tab();
    });
    expect(onAction).not.toHaveBeenCalled();
  });

  it('UIC-CARD-5.4 acts on a card from the grid or the item', async () => {
    const onAction = vi.fn();
    const onOpen = vi.fn();
    render(
      <CardGrid aria-label="Cities" onAction={onAction}>
        <CardGridItem id="lisbon" textValue="Lisbon">
          <Card title="Lisbon" role="group" />
        </CardGridItem>
        <CardGridItem id="oslo" textValue="Oslo" onAction={onOpen}>
          <Card title="Oslo" role="group" />
        </CardGridItem>
      </CardGrid>,
    );
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(onAction).toHaveBeenCalledWith('lisbon');
    await userEvent.click(screen.getByRole('group', { name: 'Oslo' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe('Card root ref', () => {
  it('UIC-CARD-2.5 forwards ref to its root', () => {
    const ref = { current: null as HTMLElement | null };
    const { container } = render(
      <Card ref={ref} title="Harbour">
        Ferries
      </Card>,
    );
    expect(ref.current).not.toBeNull();
    expect(ref.current).toBe(container.querySelector('.ui-card'));
    expect(ref.current?.tagName).toBe('SECTION');
  });
});

it('UIC-CARD-8.1 composes independent header actions and collapsible card regions', async () => {
  const user = userEvent.setup();
  const onOpen = vi.fn();
  const onEdit = vi.fn();
  const footer = { current: null as HTMLElement | null };
  render(
    <Card onAction={onOpen} isCollapsible>
      <>
        <CardHeader className="caller">
          <CardTitle>
            <CardTitleAction>Field notes</CardTitleAction>
          </CardTitle>
          <CardDescription>From the west trail</CardDescription>
          <CardAction>
            <button type="button" onClick={onEdit}>
              Edit notes
            </button>
          </CardAction>
        </CardHeader>
        <CardContent id="observations">
          <input aria-label="Observation" defaultValue="New tracks" />
        </CardContent>
      </>
      <CardFooter ref={footer} id="updated">
        Updated today
      </CardFooter>
    </Card>,
  );
  const card = screen.getByRole('region', { name: 'Field notes' });
  const edit = within(card).getByRole('button', { name: 'Edit notes' });
  const observation = within(card).getByRole('textbox', { name: 'Observation' });
  expect(card.querySelector('.ui-card__header')).toHaveClass('caller');
  expect(footer.current).toHaveTextContent('Updated today');
  expectHooksMatchSpec(card, 'CARD', {
    slots: ['header', 'title', 'action', 'description', 'actions', 'body', 'footer'],
  });
  await user.click(edit);
  expect(onEdit).toHaveBeenCalledTimes(1);
  expect(onOpen).not.toHaveBeenCalled();
  await user.click(within(card).getByRole('button', { name: 'Field notes' }));
  expect(onOpen).toHaveBeenCalledTimes(1);
  const toggle = within(card).getByRole('button', { name: 'Details Field notes' });
  expect(toggle.getAttribute('aria-controls')?.split(' ')).toEqual(['observations', 'updated']);
  await user.click(toggle);
  expect(observation).not.toBeVisible();
  expect(footer.current).not.toBeVisible();
  await user.click(toggle);
  expect(within(card).getByRole('textbox', { name: 'Observation' })).toBe(observation);
});
