import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SvgMarkup } from './svg-markup.js';

/** Groups that each draw the group before them `width` times, `levels` deep. */
function nestedUses(levels: number, width: number): string {
  let defs = '<rect id="u0" width="1" height="1"/>';
  for (let level = 1; level <= levels; level += 1) {
    defs += `<g id="u${level}">${`<use href="#u${level - 1}"/>`.repeat(width)}</g>`;
  }
  return `<svg viewBox="0 0 10 10"><defs>${defs}</defs><use href="#u${levels}"/></svg>`;
}

/** Masks whose content is masked by the mask before them. */
function nestedMasks(levels: number, width: number): string {
  let defs = '<mask id="m0"><rect width="1" height="1"/></mask>';
  for (let level = 1; level <= levels; level += 1) {
    const rect = `<rect style="mask: url(#m${level - 1})" width="1" height="1"/>`;
    defs += `<mask id="m${level}">${rect.repeat(width)}</mask>`;
  }
  return `<svg viewBox="0 0 10 10"><defs>${defs}</defs><rect id="shape" mask="url(#m${levels})"/></svg>`;
}

function linkedUses(container: HTMLElement) {
  return container.querySelectorAll('use[href]');
}

describe('SvgMarkup reference bounds', () => {
  it('UIC-SVG-MARKUP-1.5 keeps ordinary nested references', () => {
    const { container } = render(<SvgMarkup markup={nestedUses(2, 10)} />);
    expect(linkedUses(container)).toHaveLength(21);
  });

  it('UIC-SVG-MARKUP-1.5 drops the references that would draw past the bound', () => {
    const { container } = render(<SvgMarkup markup={nestedUses(8, 10)} />);
    expect(container.querySelectorAll('use')).toHaveLength(81);
    expect(linkedUses(container)).toHaveLength(0);
  });

  it('UIC-SVG-MARKUP-1.5 counts what masks, patterns and clip paths draw', () => {
    const { container } = render(<SvgMarkup markup={nestedMasks(5, 10)} />);
    expect(container.querySelector('svg > rect')).not.toHaveAttribute('mask');
    const view = render(<SvgMarkup markup={nestedMasks(1, 10)} />);
    expect(view.container.querySelector('svg > rect')).toHaveAttribute('mask');
  });

  it('UIC-SVG-MARKUP-1.5 bounds many references to one large group together', () => {
    const group = `<g id="big">${'<path d="M0 0"/>'.repeat(999)}</g>`;
    const markup = `<svg><defs>${group}</defs>${'<use href="#big"/>'.repeat(30)}</svg>`;
    const { container } = render(<SvgMarkup markup={markup} />);
    expect(linkedUses(container)).toHaveLength(0);
    const few = markup.replace('<use href="#big"/>'.repeat(21), '');
    expect(linkedUses(render(<SvgMarkup markup={few} />).container)).toHaveLength(9);
  });

  it.each([
    ['a fill pattern its content inherits', 'pattern', '<g fill="url(#p-)">', '<rect/>'],
    [
      'a mask read from a custom property',
      'mask',
      '<g style="--m: url(#p-)">',
      '<rect style="mask: var(--m)"/>',
    ],
  ])('UIC-SVG-MARKUP-1.5 counts %s', (_, tag, open, shape) => {
    let defs = `<${tag} id="p0"><rect/></${tag}>`;
    for (let level = 1; level <= 5; level += 1) {
      const group = open.replace('p-', `p${level - 1}`).replaceAll('--m', `--m${level}`);
      const shapes = shape.replace('--m', `--m${level}`).repeat(10);
      defs += `<${tag} id="p${level}">${group}${shapes}</g></${tag}>`;
    }
    const { container } = render(<SvgMarkup markup={`<svg><defs>${defs}</defs></svg>`} />);
    expect(container.querySelector('[id$="p5"]')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('url(');
  });

  it('UIC-SVG-MARKUP-1.5 counts what an animation linked to a shape paints it with', () => {
    let defs = '<mask id="p0"><rect/></mask>';
    for (let level = 1; level <= 5; level += 1) {
      const shapes = Array.from({ length: 10 }, (_, at) => `<rect id="r${level}${at}"/>`);
      const animations = shapes.map(
        (_, at) => `<set href="#r${level}${at}" attributeName="mask" to="url(#p${level - 1})"/>`,
      );
      defs += `<mask id="p${level}">${shapes.join('')}</mask>${animations.join('')}`;
    }
    const { container } = render(<SvgMarkup markup={`<svg><defs>${defs}</defs></svg>`} />);
    expect(container.querySelectorAll('set')).toHaveLength(50);
    expect(container.innerHTML).not.toContain('url(');
  });

  it('UIC-SVG-MARKUP-1.5 keeps a clip path around a large drawing', () => {
    const markup = `<svg><clipPath id="c"><rect/></clipPath><g clip-path="url(#c)">${'<path d="M0 0"/>'.repeat(12_000)}</g></svg>`;
    const { container } = render(<SvgMarkup markup={markup} />);
    expect(container.querySelector('g')).toHaveAttribute('clip-path');
  });

  it('UIC-SVG-MARKUP-1.5 drops references that draw themselves, not a link that only animates', () => {
    const loop =
      '<svg><g id="a"><use href="#b"/></g><g id="b"><use href="#a"/></g><use href="#a"/></svg>';
    expect(linkedUses(render(<SvgMarkup markup={loop} />).container)).toHaveLength(0);
    const spin =
      '<svg><g id="spin"><animate href="#spin" attributeName="x"/><rect/></g><use href="#spin"/></svg>';
    const { container } = render(<SvgMarkup markup={spin} />);
    expect(linkedUses(container)).toHaveLength(1);
    expect(container.querySelector('animate')).toHaveAttribute('href');
  });

  it('UIC-SVG-MARKUP-1.5 keeps a gradient however many shapes it fills', () => {
    const stops = '<stop offset="0"/>'.repeat(20);
    const markup = `<svg><linearGradient id="g">${stops}</linearGradient>${'<path fill="url(#g)"/>'.repeat(2000)}</svg>`;
    const { container } = render(<SvgMarkup markup={markup} />);
    expect(container.querySelectorAll('path[fill]')).toHaveLength(2000);
  });

  it('UIC-SVG-MARKUP-1.5 counts a chain of references longer than the call stack', () => {
    let defs = '<rect id="u0"/>';
    for (let link = 1; link <= 20_000; link += 1) {
      defs += `<use id="u${link}" href="#u${link - 1}"/>`;
    }
    const { container } = render(
      <SvgMarkup markup={`<svg><use href="#u20000"/><defs>${defs}</defs></svg>`} />,
    );
    expect(container.querySelector('svg > use')).not.toHaveAttribute('href');
  });
});
