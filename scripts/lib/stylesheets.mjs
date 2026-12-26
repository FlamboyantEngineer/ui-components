// Reads the stylesheets of labs/ for the checks, parsed by PostCSS.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';

/** Every stylesheet in `dir`, by name, with its text and its parsed tree. */
export function readStylesheets(dir) {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.css'))
    .sort()
    .map((file) => {
      const css = readFileSync(join(dir, file), 'utf8');
      return { file, css, tree: postcss.parse(css, { from: file }) };
    });
}

/** A color written out rather than read from a token. */
export const colorLiteral =
  /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|\b(?:white|black|red|green|blue|gray|grey|yellow|orange|purple|pink)\b/i;

/** The parts of `text` between the characters `separates` accepts outside brackets, without the empty ones. */
function splitOutsideBrackets(text, separates) {
  const parts = [];
  let depth = 0;
  let part = '';
  const close = () => {
    if (part.trim()) parts.push(part.trim());
    part = '';
  };
  for (const character of text) {
    if (character === '(' || character === '[') depth += 1;
    else if (character === ')' || character === ']') depth -= 1;
    if (depth === 0 && separates(character)) close();
    else part += character;
  }
  close();
  return parts;
}

/** The compound selectors of a complex selector, in order, without its combinators. */
const compoundsOf = (selector) =>
  splitOutsideBrackets(selector, (character) => /[\s>+~]/.test(character));

/** Whether a compound selector names its element by a class, an id, an attribute or a tag. */
function namesElement(compound) {
  let plain = '';
  for (let index = 0; index < compound.length; index += 1) {
    const call = /^:([\w-]+)\(/.exec(compound.slice(index));
    if (!call) {
      plain += compound[index];
      continue;
    }
    let end = index + call[0].length;
    for (let depth = 1; depth > 0 && end < compound.length; end += 1) {
      if (compound[end] === '(') depth += 1;
      else if (compound[end] === ')') depth -= 1;
    }
    // `:is()` and `:where()` name an element when every choice does; no other function narrows.
    if (call[1] === 'is' || call[1] === 'where') {
      const choices = splitOutsideBrackets(
        compound.slice(index + call[0].length, end - 1),
        (character) => character === ',',
      );
      if (choices.every((choice) => namesElement(compoundsOf(choice).at(-1) ?? ''))) return true;
    }
    index = end - 1;
  }
  return /[.#[\w]/.test(plain.replaceAll(/::?[\w-]+/g, ''));
}

/**
 * Whether a complex selector draws an unnamed element after a `:has()`: `tr:has(.x) > *`. A browser
 * cannot tell which elements such a rule reaches, so it restyles the whole subtree of every element
 * a `:has()` rule watches, the page's for a rule on `body`, on each change inside it.
 */
export function drawsUnnamedAfterHas(selector) {
  const compounds = compoundsOf(selector);
  const subject = compounds.pop() ?? '';
  return compounds.some((compound) => compound.includes(':has(')) && !namesElement(subject);
}

/** The selectors of a rule with the selectors of the rules it nests in written out. */
export function writtenOutSelectors(rule) {
  const outer = rule.parent?.type === 'rule' ? writtenOutSelectors(rule.parent) : [];
  if (outer.length === 0) return rule.selectors;
  return rule.selectors.flatMap((selector) =>
    outer.map((parent) =>
      selector.includes('&') ? selector.replaceAll('&', parent) : `${parent} ${selector}`,
    ),
  );
}
