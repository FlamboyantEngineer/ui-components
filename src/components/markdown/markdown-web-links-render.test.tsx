import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown } from './markdown.js';

describe('Markdown web links and link schemes', () => {
  it('UIC-MARKDOWN-1.15 draws written web addresses as links that open in a new tab', () => {
    const { rerender } = render(<Markdown source="Docs at www.example.com." webLinks />);
    const link = screen.getByRole('link', { name: /www\.example\.com/ });
    expect(link).toHaveAttribute('href', 'https://www.example.com');
    expect(link).toHaveAttribute('target', '_blank');
    // While streaming, an address is a link as it arrives.
    rerender(<Markdown source="Docs at https://example.org/gu" webLinks isStreaming />);
    expect(screen.getByRole('link', { name: /example\.org/ })).toHaveAttribute(
      'href',
      'https://example.org/gu',
    );
    rerender(<Markdown source="Docs at https://example.org/guide" webLinks isStreaming />);
    expect(screen.getByRole('link', { name: /example\.org/ })).toHaveAttribute(
      'href',
      'https://example.org/guide',
    );
    rerender(<Markdown source="Docs at https://example.org/guide" isStreaming />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('UIC-MARKDOWN-1.16 keeps a link of the host scheme in the page', () => {
    render(<Markdown source="[Open settings](app:settings)" linkSchemes={['app']} />);
    const link = screen.getByRole('link', { name: 'Open settings' });
    expect(link).toHaveAttribute('href', 'app:settings');
    expect(link).not.toHaveAttribute('target');
  });
});
