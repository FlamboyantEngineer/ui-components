import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ana, ben, helper } from '../../../test/chat-fixtures.js';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { fr } from '../../core/locales/index.js';
import { UiProvider } from '../../core/provider.js';
import { HeadingLevelContext } from '../section-header/section-header.js';
import { ChatHeader } from './chat-header.js';

describe('ChatHeader', () => {
  it('UIC-CHAT-5.2 omits blank headings and keeps the actions and status', () => {
    const { rerender } = render(
      <ChatHeader title="   " status="Working" actions={<button type="button">Mute</button>} />,
    );
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mute' })).toBeVisible();
    expect(screen.getByText('Working')).toBeVisible();
    rerender(<ChatHeader title="Team" />);
    expect(screen.getByRole('heading', { name: 'Team', level: 3 })).toBeVisible();
  });

  it('UIC-CHAT-5.2 localizes group presence unless a participant supplies a label', async () => {
    const user = userEvent.setup();
    const header = (
      <ChatHeader
        title="Team"
        participants={[
          { ...ana, statusLabel: undefined },
          { ...ben, status: 'busy', statusLabel: 'With a guest' },
        ]}
      />
    );
    const { rerender } = render(<UiProvider>{header}</UiProvider>);
    await user.click(screen.getByRole('button', { name: /Ana Lopez/ }));
    const people = within(await screen.findByRole('dialog'));
    expect(people.getByText('Active')).toBeVisible();
    expect(people.getByText('With a guest')).toBeVisible();
    rerender(<UiProvider translation={fr}>{header}</UiProvider>);
    expect(people.getByText('Actif')).toBeVisible();
    expect(people.getByText('With a guest')).toBeVisible();
  });

  it('UIC-CHAT-5.2 shows one participant with their presence, the title, the line and the actions', () => {
    const { container } = render(
      <ChatHeader
        id="header"
        className="caller"
        data-testid="probe"
        title="Ana Lopez"
        participants={[ana]}
        status="Ana Lopez is typing…"
        actions={<button type="button">Mute</button>}
      />,
    );
    const root = htmlElement(container.querySelector('.ui-chat-header'));
    expect(root).toHaveAttribute('id', 'header');
    expect(root).toHaveClass('caller');
    expect(screen.getByRole('heading', { level: 3, name: 'Ana Lopez' })).toBeVisible();
    expect(screen.getByRole('img', { name: 'Ana Lopez, Active' })).toBeVisible();
    const status = root.querySelector('.ui-chat-header__status');
    expect(status).toHaveTextContent('Ana Lopez is typing…');
    expect(status).toHaveAttribute('aria-hidden', 'true');
    expect(within(root).getByRole('button', { name: 'Mute' })).toBeVisible();
    expectHooksMatchSpec(container, 'CHAT', {
      slots: [
        'ui-chat-header__avatar',
        'ui-chat-header__text',
        'ui-chat-header__title',
        'ui-chat-header__status',
        'ui-chat-header__actions',
      ],
      callerAttributes: ['data-testid'],
    });
  });

  it('UIC-CHAT-5.2 draws a participant without presence decoratively, an assistant rounded', () => {
    const { container } = render(<ChatHeader title="Trip helper" participants={[helper]} />);
    const avatar = container.querySelector('.ui-chat-header__avatar');
    expect(avatar).toHaveAttribute('aria-hidden', 'true');
    expect(avatar).toHaveAttribute('data-shape', 'rounded');
    expect(container.querySelector('.ui-chat-header__status')).toBeNull();
    expect(container.querySelector('.ui-chat-header__actions')).toBeNull();
  });

  it('UIC-CHAT-5.2 stacks several participants and lists them with their presence', async () => {
    const user = userEvent.setup();
    render(
      <HeadingLevelContext value={1}>
        <ChatHeader
          title="Team"
          participants={[
            ana,
            ben,
            { ...ben, id: 'b2', name: 'Bo' },
            { ...ben, id: 'b3', name: 'Cy' },
          ]}
        />
      </HeadingLevelContext>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Team' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Ana Lopez/ }));
    const list = await screen.findByRole('dialog');
    expect(within(list).getByText('Active')).toBeVisible();
    expect(within(list).getByText('Cy')).toBeVisible();
  });
});
