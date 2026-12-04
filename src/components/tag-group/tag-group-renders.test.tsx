import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as IconModule from '../icon/icon.js';
import { Tag, TagGroup } from './tag-group.js';

// Every remove button draws one close icon, so the icon's renders count the remove buttons drawn.
const iconRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('../icon/icon.js', async (importOriginal) => {
  const original = await importOriginal<typeof IconModule>();
  return {
    ...original,
    Icon: (props: Parameters<typeof original.Icon>[0]) => {
      iconRenders.count += 1;
      return original.Icon(props);
    },
  };
});

const fruit = ['Apple', 'Pear', 'Plum', 'Fig', 'Kiwi'].map((name) => ({ id: name, name }));
const remove = () => {};

function Baskets({ count }: { count: number }) {
  const [, setTick] = useState(0);
  return (
    <>
      <button type="button" onClick={() => setTick((tick) => tick + 1)}>
        Render again
      </button>
      {Array.from({ length: count }, (_, index) => (
        <TagGroup key={index} aria-label={`Basket ${index}`} items={fruit} onRemove={remove}>
          {renderTag}
        </TagGroup>
      ))}
    </>
  );
}

function renderTag(item: { id: string; name: string }) {
  return <Tag id={item.id}>{item.name}</Tag>;
}

describe('TagGroup render cost', () => {
  beforeEach(() => {
    iconRenders.count = 0;
  });

  it('UIC-TAG-GROUP-1.8 draws no remove button again when the reader switches between keys and pointer', async () => {
    const user = userEvent.setup();
    render(<Baskets count={4} />);
    expect(iconRenders.count).toBe(20);
    iconRenders.count = 0;
    await user.keyboard('a');
    await user.pointer({ keys: '[MouseLeft]', target: document.body });
    await user.keyboard('a');
    expect(iconRenders.count).toBe(0);
  });

  it('UIC-TAG-GROUP-1.8 renders no tag for a parent render with the same props', async () => {
    const user = userEvent.setup();
    render(<Baskets count={3} />);
    iconRenders.count = 0;
    await user.click(screen.getByRole('button', { name: 'Render again' }));
    expect(iconRenders.count).toBe(0);
  });

  it('UIC-TAG-GROUP-1.8 draws only the changed tag when the items change', async () => {
    const user = userEvent.setup();
    function Basket() {
      const [items, setItems] = useState(fruit);
      return (
        <TagGroup
          aria-label="Basket"
          items={items}
          onRemove={(keys) => setItems((current) => current.filter((item) => !keys.has(item.id)))}
        >
          {(item) => <Tag id={item.id}>{item.name}</Tag>}
        </TagGroup>
      );
    }
    render(<Basket />);
    iconRenders.count = 0;
    await user.click(screen.getByRole('button', { name: 'Remove Pear' }));
    expect(screen.queryByRole('row', { name: 'Pear' })).not.toBeInTheDocument();
    expect(iconRenders.count).toBe(0);
  });

  it('UIC-TAG-GROUP-2.2 describes Delete on the removable tag a key focused', async () => {
    const user = userEvent.setup();
    render(
      <>
        <TagGroup aria-label="Basket" onRemove={remove}>
          <Tag id="apple">Apple</Tag>
          <Tag id="pear">Pear</Tag>
        </TagGroup>
        <TagGroup aria-label="Shelf">
          <Tag id="fig">Fig</Tag>
        </TagGroup>
      </>,
    );
    await user.tab();
    const apple = screen.getByRole('row', { name: 'Apple' });
    expect(apple).toHaveFocus();
    expect(apple).toHaveAccessibleDescription('Press Delete to remove tag.');
    expect(screen.getByRole('row', { name: 'Pear' })).not.toHaveAttribute('aria-describedby');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('row', { name: 'Pear' })).toHaveAccessibleDescription(
      'Press Delete to remove tag.',
    );
    expect(apple).not.toHaveAttribute('aria-describedby');
    await user.tab();
    await user.tab();
    const fig = screen.getByRole('row', { name: 'Fig' });
    expect(fig).toHaveFocus();
    expect(fig).not.toHaveAttribute('aria-describedby');
  });

  it('UIC-TAG-GROUP-2.2 gives a tag the pointer focused no Delete description', async () => {
    const user = userEvent.setup();
    render(
      <TagGroup aria-label="Basket" onRemove={remove}>
        <Tag id="apple">Apple</Tag>
      </TagGroup>,
    );
    await user.click(screen.getByText('Apple'));
    const apple = screen.getByRole('row', { name: 'Apple' });
    expect(apple).toHaveFocus();
    expect(apple).not.toHaveAttribute('aria-describedby');
  });
});
