import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import {
  GridList,
  GridListItem,
  ListBox,
  ListBoxItem,
  Menu,
  MenuItem,
  Tag,
  TagGroup,
  TagList,
} from '../src/primitives/index.js';

// The browser's default for the last key pressed, read after every handler, React's included.
const pressed: KeyboardEvent[] = [];
function record(event: KeyboardEvent) {
  pressed.push(event);
}

function lastKeyKeptDefault() {
  const event = pressed.at(-1);
  expect(event).toBeDefined();
  return !event?.defaultPrevented;
}

window.addEventListener('keydown', record);
afterEach(() => {
  pressed.length = 0;
});

const names = ['Alpha', 'Bravo', 'Charlie', 'Delta'];

describe('collection paging keys', () => {
  it('UIC-PRIMITIVES-3.1 a grid list keeps the page still on Home, End, Page Up and Page Down', async () => {
    const user = userEvent.setup();
    render(
      <GridList aria-label="Names">
        {names.map((name) => (
          <GridListItem key={name} id={name} textValue={name}>
            {name}
          </GridListItem>
        ))}
      </GridList>,
    );
    await user.tab();
    for (const key of ['{End}', '{Home}', '{PageDown}', '{PageUp}', '{Control>}{End}{/Control}']) {
      await user.keyboard(key);
      expect(lastKeyKeptDefault(), key).toBe(false);
    }
    await user.keyboard('{End}');
    expect(screen.getByRole('row', { name: 'Delta' })).toHaveFocus();
  });

  it('UIC-PRIMITIVES-3.1 a list box, a menu and a tag list keep the page still on End', async () => {
    const user = userEvent.setup();
    render(
      <>
        <ListBox aria-label="Fruit">
          {names.map((name) => (
            <ListBoxItem key={name} id={name}>
              {name}
            </ListBoxItem>
          ))}
        </ListBox>
        <Menu aria-label="Actions">
          {names.map((name) => (
            <MenuItem key={name} id={name}>
              {name}
            </MenuItem>
          ))}
        </Menu>
        <TagGroup aria-label="Tags">
          <TagList>
            {names.map((name) => (
              <Tag key={name} id={name}>
                {name}
              </Tag>
            ))}
          </TagList>
        </TagGroup>
      </>,
    );
    for (const item of [
      screen.getByRole('option', { name: 'Alpha' }),
      screen.getByRole('menuitem', { name: 'Alpha' }),
      screen.getByRole('row', { name: 'Alpha' }),
    ]) {
      await user.click(item);
      await user.keyboard('{End}');
      expect(lastKeyKeptDefault()).toBe(false);
    }
  });

  it('UIC-PRIMITIVES-3.1 keeps the default for a text field inside an item and for Alt', async () => {
    const user = userEvent.setup();
    render(
      <GridList aria-label="Names">
        <GridListItem id="a" textValue="Alpha">
          <input aria-label="Rename" defaultValue="Alpha" />
        </GridListItem>
        <GridListItem id="b" textValue="Bravo">
          Bravo
        </GridListItem>
      </GridList>,
    );
    await user.click(screen.getByLabelText('Rename'));
    await user.keyboard('{End}');
    expect(lastKeyKeptDefault()).toBe(true);
    await user.click(screen.getByRole('row', { name: 'Bravo' }));
    await user.keyboard('{Alt>}{Home}{/Alt}');
    expect(lastKeyKeptDefault()).toBe(true);
  });

  it('UIC-PRIMITIVES-3.1 leaves keys outside a collection alone', async () => {
    const user = userEvent.setup();
    render(<button type="button">Outside</button>);
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    await user.keyboard('{End}');
    expect(lastKeyKeptDefault()).toBe(true);
  });

  it('UIC-PRIMITIVES-3.1 keeps the default for a text field inside an item in a shadow root', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const container = host
      .attachShadow({ mode: 'open' })
      .appendChild(document.createElement('div'));
    render(
      <GridList aria-label="Names">
        <GridListItem id="a" textValue="Alpha">
          <input aria-label="Rename" defaultValue="Alpha" />
        </GridListItem>
      </GridList>,
      { container },
    );
    const field = container.querySelector('input');
    expect(field).not.toBeNull();
    for (const key of ['Home', 'End', 'PageUp', 'PageDown']) {
      field?.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }),
      );
      expect(lastKeyKeptDefault(), key).toBe(true);
    }
    host.remove();
  });
});
