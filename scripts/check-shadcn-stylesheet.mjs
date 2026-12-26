#!/usr/bin/env node
// Keeps the shadcn/ui stylesheet's own parts (labs/shadcn/) to the rules that apply to them
// (UIC-LABS-3.11): each component partial is named after a reference partial and selects only hook
// classes that partial draws, so a renamed hook fails here rather than silently losing its look and
// each component's rules stay in one file; every custom property is a reference token, a shadcn/ui
// token or one of the bridge's own --ref-shadcn-* values; literal colors stay in the token defaults
// and the bridge; no rule styles the lab page; and a rule names the element it draws after a
// `:has()` (UIC-LABS-3.16).

import { option, reportProblems } from '../tooling/lib/script.mjs';
import { referenceDir, SHADCN_PARTS, shadcnDir } from './lib/labs.mjs';
import {
  colorLiteral,
  drawsUnnamedAfterHas,
  readStylesheets,
  writtenOutSelectors,
} from './lib/stylesheets.mjs';

/** The tokens a shadcn/ui theme defines, which the parts read and the token defaults set. */
const SHADCN_TOKENS = new Set([
  '--radius',
  ...[
    'background',
    'foreground',
    'card',
    'card-foreground',
    'popover',
    'popover-foreground',
    'primary',
    'primary-foreground',
    'secondary',
    'secondary-foreground',
    'muted',
    'muted-foreground',
    'accent',
    'accent-foreground',
    'destructive',
    'border',
    'input',
    'ring',
    'chart-1',
    'chart-2',
    'chart-3',
    'chart-4',
    'chart-5',
    'sidebar',
    'sidebar-foreground',
    'sidebar-primary',
    'sidebar-primary-foreground',
    'sidebar-accent',
    'sidebar-accent-foreground',
    'sidebar-border',
    'sidebar-ring',
    'font-sans',
    'font-mono',
    // The tones shadcn/ui's theming guide leaves to the app.
    'success',
    'warning',
    'warning-fill',
    'warning-foreground',
    'info',
  ].map((name) => `--${name}`),
]);

const withoutComments = (css) =>
  css.replaceAll(/\/\*[\s\S]*?\*\//g, (comment) => comment.replaceAll(/[^\n]/g, ' '));
const lineOf = (css, index) => css.slice(0, index).split('\n').length;

const hooksOf = (text) => text.match(/\.ui-[\w-]+/g) ?? [];

/**
 * Each selector of the style rules in `tree`, nested ones too, with its offset and its hooks. A
 * nested selector that names no hook (`&:hover`) selects those of the rule around it.
 */
function* selectorsOf(tree) {
  const rules = [];
  tree.walkRules((rule) => {
    const { parent } = rule;
    const isKeyframe = parent && 'name' in parent && /keyframes$/i.test(String(parent.name));
    if (!isKeyframe) rules.push(rule);
  });
  for (const rule of rules) {
    const outer = [];
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type === 'rule') outer.push(...hooksOf(parent.selector));
    }
    let from = 0;
    for (const part of rule.selectors) {
      from = rule.selector.indexOf(part, from);
      const own = hooksOf(part);
      yield {
        selector: part.replaceAll(/\s+/g, ' '),
        index: rule.source.start.offset + from,
        hooks: own.length > 0 ? own : outer,
      };
      from += part.length;
    }
  }
}

/** The problems of the parts in `dir`, against the reference partials in `reference`. */
function shadcnPartProblems(dir, reference) {
  const problems = [];
  const referenceParts = new Map(
    readStylesheets(reference).map(({ file, css }) => [file, withoutComments(css)]),
  );
  const referenceCss = [...referenceParts.values()].join('\n');
  const hooks = new Set(referenceCss.match(/\.ui-[\w-]+/g));
  const referenceTokens = new Set(referenceCss.match(/--ref-[\w-]+/g));
  const shared = new Set(Object.values(SHADCN_PARTS).map((name) => `${name}.css`));

  const parts = readStylesheets(dir).map((part) => ({ ...part, css: withoutComments(part.css) }));
  const own = new Set();
  for (const { file, tree } of parts) {
    // Such a rule makes every change under a watched element restyle all of it (UIC-LABS-3.16).
    tree.walkRules((rule) => {
      for (const selector of writtenOutSelectors(rule)) {
        if (drawsUnnamedAfterHas(selector))
          problems.push(
            `labs/shadcn/${file}:${rule.positionBy().line}: "${selector}" draws an unnamed element after :has(); name it by a class, an attribute or a tag`,
          );
      }
    });
  }
  for (const { file, css } of parts) {
    for (const match of css.matchAll(/(--ref-shadcn-[\w-]+)\s*:/g)) {
      if (file !== 'bridge.css') {
        problems.push(
          `labs/shadcn/${file}:${lineOf(css, match.index)}: ${match[1]} belongs in bridge.css`,
        );
      }
      own.add(match[1]);
    }
  }
  const used = new Set();
  for (const { file, css, tree } of parts) {
    const at = (index) => `labs/shadcn/${file}:${lineOf(css, index)}`;
    const component = !shared.has(file);
    const namesake = referenceParts.get(file);
    if (component && namesake === undefined) {
      problems.push(`labs/shadcn/${file}: no reference partial is named ${file}`);
    }
    for (const match of css.matchAll(/\.ui-[\w-]+/g)) {
      if (!hooks.has(match[0])) {
        problems.push(`${at(match.index)}: ${match[0]} is not a hook any reference partial draws`);
      }
    }
    if (component && namesake !== undefined) {
      const drawn = new Set(namesake.match(/\.ui-[\w-]+/g));
      for (const { selector, index, hooks: selected } of selectorsOf(tree)) {
        if (!selected.some((hook) => drawn.has(hook))) {
          problems.push(`${at(index)}: ${selector} selects no hook reference/${file} draws`);
        }
      }
    }
    for (const match of css.matchAll(/#lab-[\w-]+|\[data-lab-[\w-]+/g)) {
      problems.push(`${at(match.index)}: ${match[0]} styles the lab page`);
    }
    for (const match of css.matchAll(/(--[\w-]+)(\s*:)?/g)) {
      const [, name, defines] = match;
      if (!defines) used.add(name);
      const allowed =
        file === 'tokens.css'
          ? SHADCN_TOKENS.has(name)
          : SHADCN_TOKENS.has(name) || referenceTokens.has(name) || own.has(name);
      if (!allowed) {
        problems.push(
          `${at(match.index)}: ${name} is neither a ${file === 'tokens.css' ? 'shadcn/ui token' : 'reference token, a shadcn/ui token nor a --ref-shadcn-* value of the bridge'}`,
        );
      }
      if (defines && component && SHADCN_TOKENS.has(name)) {
        problems.push(`${at(match.index)}: ${name} is the host's to define; set it in tokens.css`);
      }
    }
    if (component) {
      for (const match of css.matchAll(/:\s*([^;{}]+);/g)) {
        if (colorLiteral.test(match[1])) {
          problems.push(`${at(match.index)}: literal color; name it in the bridge or use a token`);
        }
      }
    }
  }
  for (const name of own) {
    if (!used.has(name)) problems.push(`labs/shadcn/bridge.css: ${name} is defined but never used`);
  }
  return problems;
}

reportProblems(shadcnPartProblems(option('dir', shadcnDir), option('reference', referenceDir)), {
  heading: 'shadcn/ui stylesheet problems',
  success: 'The shadcn/ui stylesheet parts select reference hooks and use known tokens.',
});
