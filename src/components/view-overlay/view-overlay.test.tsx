import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { ToolCard as RootToolCard, ViewOverlay as RootViewOverlay } from '../../index.js';
import { Button } from '../button/button.js';
import { ToolCard } from './tool-card.js';
import { ViewOverlay, ViewOverlayItem } from './view-overlay.js';
import { viewOverlayAnchors } from './view-overlay-anchors.js';

function cellOf(container: HTMLElement, anchor: string): HTMLElement {
  const cell = container.querySelector<HTMLElement>(
    `.ui-view-overlay__cell[data-anchor="${anchor}"]`,
  );
  if (!cell) throw new Error(`No cell at ${anchor}`);
  return cell;
}

describe('ViewOverlay', () => {
  it('UIC-VIEW-OVERLAY-1.1 holds the view and a cell for each anchor, each overlay in its own', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(
      <ViewOverlay
        id="map"
        ref={ref}
        overlays={
          <>
            <ViewOverlayItem anchor="bottom-end" label="Scale">
              1 km
            </ViewOverlayItem>
            <ViewOverlayItem anchor="bottom-end" label="Credits">
              Sample data
            </ViewOverlayItem>
            <ViewOverlayItem label="Note">Drag to pan</ViewOverlayItem>
          </>
        }
      >
        <canvas aria-label="Map" />
      </ViewOverlay>,
    );
    expect(ref.current).toHaveAttribute('id', 'map');
    expect(container.querySelector('.ui-view-overlay__view canvas')).toBeInTheDocument();
    const cells = container.querySelectorAll('.ui-view-overlay__cell');
    expect([...cells].map((cell) => cell.getAttribute('data-anchor'))).toEqual(viewOverlayAnchors);
    const corner = cellOf(container, 'bottom-end');
    expect(
      within(corner)
        .getAllByRole('group')
        .map((group) => group.textContent),
    ).toEqual(['1 km', 'Sample data']);
    expect(
      within(cellOf(container, 'top-start')).getByRole('group', { name: 'Note' }),
    ).toHaveAttribute('data-framed', 'true');
    expect(RootViewOverlay).toBe(ViewOverlay);
    expectHooksMatchSpec(container, 'VIEW-OVERLAY');
  });

  it('UIC-VIEW-OVERLAY-1.2 makes a toolbar of controls, one tab stop that the arrows walk', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <>
        <button type="button">Before</button>
        <ViewOverlay
          overlays={
            <ViewOverlayItem anchor="top" label="View tools" isToolbar isFramed={false}>
              <Button>Pan</Button>
              <Button>Zoom</Button>
            </ViewOverlayItem>
          }
        >
          <div>View</div>
        </ViewOverlay>
      </>,
    );
    const toolbar = screen.getByRole('toolbar', { name: 'View tools' });
    const item = container.querySelector('.ui-view-overlay__item');
    expect(item).toHaveAttribute('data-toolbar', 'true');
    expect(item).not.toHaveAttribute('data-framed');
    await user.click(screen.getByRole('button', { name: 'Before' }));
    await user.tab();
    expect(within(toolbar).getByRole('button', { name: 'Pan' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(within(toolbar).getByRole('button', { name: 'Zoom' })).toHaveFocus();
    expectHooksMatchSpec(container, 'VIEW-OVERLAY');
  });
});

describe('ToolCard', () => {
  it('UIC-VIEW-OVERLAY-3.1 is a group named by its title, with a close button that asks to close', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const ref = createRef<HTMLDivElement>();
    const { container } = render(
      <ViewOverlay
        overlays={
          <ToolCard title="Measure" onClose={onClose} ref={ref} id="measure">
            <p>Click two points.</p>
          </ToolCard>
        }
      >
        <div>View</div>
      </ViewOverlay>,
    );
    const card = within(cellOf(container, 'top-end')).getByRole('group', { name: 'Measure' });
    expect(card).toBe(ref.current);
    expect(card).toHaveAttribute('id', 'measure');
    expect(card.contains(document.activeElement)).toBe(false);
    const close = within(card).getByRole('button', { name: 'Close' });
    expect(close).toHaveAccessibleDescription('Measure');
    await user.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(
      within(card).getByText('Click two points.').closest('.ui-tool-card__body'),
    ).not.toBeNull();
    expect(RootToolCard).toBe(ToolCard);
    expectHooksMatchSpec(container, 'VIEW-OVERLAY');
  });

  it('UIC-VIEW-OVERLAY-3.1 leaves out the close button when it cannot close, at its own anchor', () => {
    const { container } = render(
      <ViewOverlay
        overlays={
          <ToolCard title="Layers" anchor="bottom-start" isClosable={false}>
            Roads
          </ToolCard>
        }
      >
        <div>View</div>
      </ViewOverlay>,
    );
    const card = within(cellOf(container, 'bottom-start')).getByRole('group', { name: 'Layers' });
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
  });
});
