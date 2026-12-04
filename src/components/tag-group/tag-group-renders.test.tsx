import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { Tag, TagGroup } from './tag-group.js';

// Every remove button draws one close icon, so the icon's draws count the remove buttons drawn.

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
  it('UIC-TAG-GROUP-1.8 draws no remove button again when the reader switches between keys and pointer', async () => {
    const user = userEvent.setup();
    const mounting = await countCommits(() => {
      render(<Baskets count={4} />);
    });
    expect(mounting.mounted.Icon).toBe(20);
    const counts = await countCommits(async () => {
      await user.keyboard('a');
      await user.pointer({ keys: '[MouseLeft]', target: document.body });
      await user.keyboard('a');
    });
    expect(counts.drawn.Icon).toBeUndefined();
  });

  it('UIC-TAG-GROUP-1.8 renders no tag for a parent render with the same props', async () => {
    const user = userEvent.setup();
    render(<Baskets count={3} />);
    const counts = await countCommits(() =>
      user.click(screen.getByRole('button', { name: 'Render again' })),
    );
    expect(counts.drawn).toMatchObject({ Baskets: 1 });
    expect(counts.drawn.Icon).toBeUndefined();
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
    const counts = await countCommits(() =>
      user.click(screen.getByRole('button', { name: 'Remove Pear' })),
    );
    expect(screen.queryByRole('row', { name: 'Pear' })).not.toBeInTheDocument();
    expect(counts.drawn.Icon).toBeUndefined();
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
