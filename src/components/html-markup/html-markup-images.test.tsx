import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HtmlMarkup } from './html-markup.js';
import { defaultHtmlPolicy } from './sanitize-html.js';

describe('HtmlMarkup images', () => {
  it('UIC-HTML-MARKUP-2.1 loads an image lazily without sending the page as referrer', () => {
    render(<HtmlMarkup markup={'<img src="https://example.com/pear.png" alt="A pear">'} />);
    const image = screen.getByRole('img', { name: 'A pear' });
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('decoding', 'async');
  });

  it('UIC-HTML-MARKUP-2.1 drops content attributes the default policy does not keep', () => {
    render(
      <HtmlMarkup
        markup={'<img src="/pear.png" alt="A pear" referrerpolicy="unsafe-url" loading="eager">'}
      />,
    );
    const image = screen.getByRole('img', { name: 'A pear' });
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(image).toHaveAttribute('loading', 'lazy');
  });

  it('UIC-HTML-MARKUP-2.5 keeps the attributes a host policy allows over the defaults', () => {
    const policy = {
      ...defaultHtmlPolicy,
      attributes: [...defaultHtmlPolicy.attributes, 'loading', 'referrerpolicy'],
    };
    render(
      <HtmlMarkup
        markup={'<img src="/pear.png" alt="A pear" referrerpolicy="origin" loading="eager">'}
        policy={policy}
      />,
    );
    const image = screen.getByRole('img', { name: 'A pear' });
    expect(image).toHaveAttribute('referrerpolicy', 'origin');
    expect(image).toHaveAttribute('loading', 'eager');
  });

  it('UIC-HTML-MARKUP-2.3 lets renderElement draw an image without the defaults', () => {
    render(
      <HtmlMarkup
        markup={'<img src="/pear.png" alt="A pear">'}
        renderElement={(element) =>
          element.tag === 'img' ? <img src={element.attributes.src} alt="A pear" /> : undefined
        }
      />,
    );
    expect(screen.getByRole('img', { name: 'A pear' })).not.toHaveAttribute('loading');
  });

  it('UIC-HTML-MARKUP-2.7 shows images as links to their source with the link policy', () => {
    const { container } = render(
      <HtmlMarkup
        images="link"
        markup={
          '<p><img src="https://example.com/pear.png" alt="A pear" title="Ripe"> <img src="/fig.png"></p><p><a href="/shop"><img src="/plum.png" alt="Plums"></a></p>'
        }
      />,
    );
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    const pear = screen.getByRole('link', { name: 'A pear' });
    expect(pear).toHaveAttribute('href', 'https://example.com/pear.png');
    expect(pear).toHaveAttribute('title', 'Ripe');
    expect(pear).toHaveClass('ui-html-markup__image-link');
    expect(screen.getByRole('link', { name: '/fig.png' })).toHaveAttribute('href', '/fig.png');
    const shop = screen.getByRole('link', { name: 'Plums' });
    expect(shop).toHaveAttribute('href', '/shop');
    expect(shop.querySelector('.ui-html-markup__image-link')).toHaveTextContent('Plums');
  });
});
