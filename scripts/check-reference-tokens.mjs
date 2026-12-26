#!/usr/bin/env node
// Verifies that the reference stylesheet draws on one token set (UIC-LABS-3.5): partials use the
// base tokens instead of literal colors, radii, type, focus rings, state opacity and durations;
// every token is defined once, used, and not a literal copy of another; component-scoped tokens
// carry their partial's name. Every other custom property is a measured --ui-* property a spec
// declares or a listed third-party interop variable used only in its partial. A state rule never
// sizes or places a box (UIC-LABS-3.6), and a control takes its height from the control scale at
// every size (UIC-LABS-3.7). Containers and container queries are named (UIC-LABS-3.1). A literal
// z-index stays on the in-page scale. A selected or current item is filled, never framed in the
// accent (UIC-LABS-3.13). A shorthand gives the left and the right side the same value, so a rule
// that tells them apart is written with logical properties (UIC-LABS-3.1). A rule names the element
// it draws after a `:has()` (UIC-LABS-3.16).

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { option, reportProblems } from '../tooling/lib/script.mjs';
import { root } from './lib/root.mjs';
import {
  colorLiteral,
  drawsUnnamedAfterHas,
  readStylesheets,
  writtenOutSelectors,
} from './lib/stylesheets.mjs';

const referenceDir = option('dir', join(root, 'labs', 'reference'));
const specsDir = join(root, 'specs');
const exemptMarker = 'token-exempt:';
const layoutExemptMarker = 'layout-exempt:';
const problems = [];

// Preserve offsets so a token read in a multiline value points back to the original source.
const cssSyntax = (text) =>
  text.replaceAll(/\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/g, (part) =>
    part.replaceAll(/[^\n]/g, ' '),
  );

/** The last compound selector of a complex selector: the element the rule draws. */
function lastCompound(selector) {
  let depth = 0;
  let start = 0;
  for (const [index, character] of [...selector].entries()) {
    if (character === '(' || character === '[') depth += 1;
    else if (character === ')' || character === ']') depth -= 1;
    else if (depth === 0 && /[\s>+~]/.test(character)) start = index + 1;
  }
  return selector.slice(start);
}

/** Each declaration with its selectors, property, value and original line, from one stylesheet. */
function readDeclarations({ file, tree }) {
  const declarations = [];
  tree.walk((rule) => {
    if (rule.type !== 'rule' && rule.type !== 'atrule') return;
    const nodes = rule.nodes ?? [];
    if (!nodes.some((node) => node.type === 'decl')) return;
    const ruleSelectors = [];
    for (let ancestor = rule; ancestor; ancestor = ancestor.parent) {
      if (ancestor.type === 'rule') ruleSelectors.push(ancestor.selectors);
    }
    const selectors = ruleSelectors[0] ?? [''];
    // A nested declaration depends on the enclosing states, including across conditional at-rules.
    const stateContext = cssSyntax(ruleSelectors.flat().join(' ')).replaceAll(/:not\([^)]*\)/g, '');
    const setsType = nodes.some(
      (node) => node.type === 'decl' && /^font(?:-size)?$/.test(node.prop),
    );
    const isMono = nodes.some(
      (node) => node.type === 'decl' && node.value.includes('var(--ref-mono)'),
    );
    const isAccentFill = nodes.some(
      (node) =>
        node.type === 'decl' &&
        /^background(?:-color)?$/.test(node.prop) &&
        /^var\(--ref-accent(?:-ink)?\)$/.test(node.value),
    );
    for (const node of nodes) {
      if (node.type !== 'decl') continue;
      const line = node.source?.start?.line;
      if (line === undefined) throw new Error(`${file}: missing source line for ${node.prop}`);
      const next = node.next();
      const comment =
        next?.type === 'comment' && next.source?.start?.line === (node.source?.end?.line ?? line)
          ? next.text
          : (node.raws.value?.raw ?? '');
      for (const selector of selectors) {
        declarations.push({
          file,
          selector,
          stateContext,
          property: node.prop,
          value: node.value.trim(),
          line,
          isExempt: comment.includes(exemptMarker),
          isLayoutExempt: comment.includes(layoutExemptMarker),
          isMono,
          setsType,
          isAccentFill,
        });
      }
    }
  });
  return declarations;
}

const stylesheets = readStylesheets(referenceDir);
const declarations = stylesheets.flatMap(readDeclarations);
const where = (declaration) => `labs/reference/${declaration.file}:${declaration.line}`;

const radiusValue =
  /^(?:0|50%|25%|inherit|var\(--ref-radius(?:-[a-z]+)?\)|calc\(.*var\(--ref-radius.*\))$/;
const fontSizeValue =
  /^(?:inherit|[\d.]+(?:em|rem|%)|var\(--ref-font-size(?:-[\w]+)?\)|calc\(.*\))$/;
const fontWeightValue = /^(?:inherit|normal|400|var\(--ref-font-weight-[a-z]+\))$/;
const literalDuration = /(?<![\w.-])(?:\d*\.)?\d+m?s\b/;
// States a person or a field moves through; read-only, expanded, editing, empty and loading are modes.
const transientState =
  /\[data-(?:selected|current|current-within|hovered|pressed|focused|focus-visible|focus-within|dirty|validation|pending|invalid|dragging|drop-target|disabled)[\]=]|:(?:hover|active|focus|focus-visible|focus-within|checked)\b/;
const layoutProperty =
  /^(?:display|font(?:-(?:weight|size))?|letter-spacing|line-height|(?:min-|max-)?(?:width|height|inline-size|block-size)|(?:padding|margin)(?:-[a-z-]+)?|border(?:-[a-z]+)*-width|(?:row-|column-)?gap|grid-template(?:-[a-z]+)?|flex(?:-basis)?)$/;

function isTokenFont(value) {
  if (value === 'inherit') return true;
  // A line height in px is checked on its own: only a code view may fix one.
  const parts = value.replace(/\/\s*(?:var\([^)]*\)|[\w.%+-]+)/, '').split(/\s+(?![^(]*\))/);
  return (
    /var\(--ref-(?:font|mono|script)\)$/.test(value) &&
    !parts.some(
      (part) =>
        /^[\d.]+px$/.test(part) ||
        (/^(?:bold|bolder|lighter|[1-9]00)$/.test(part) && !fontWeightValue.test(part)),
    )
  );
}

// The base's token blocks define the literals; every other rule, in the base too, draws on them.
const isTokenBlock = ({ file, selector }) =>
  file === 'base.css' && /^:root(?:\[data-theme='dark'\])?$/.test(selector);

for (const declaration of declarations) {
  const { selector, property, isExempt, isLayoutExempt } = declaration;
  const value = declaration.value.replace(/\s*!important$/, '');
  if (isTokenBlock(declaration)) continue;
  // A partial's own token draws its color from the base too; its uses are checked by property.
  if (property.startsWith('--')) {
    if (!isExempt && colorLiteral.test(value))
      problems.push(`${where(declaration)}: literal color in ${property}; use a color token`);
    continue;
  }
  const isStateRule = transientState.test(declaration.stateContext);
  if (isStateRule && layoutProperty.test(property) && !isLayoutExempt) {
    problems.push(
      `${where(declaration)}: ${property} changes with a state, so the state moves the layout; mark it with color, background, outline, shadow or a positioned part`,
    );
  }
  // A shorthand names the physical sides, so unlike sides stay put when the page reads right to left.
  const [top, right = top, bottom = top, left = right] = postcss.list.space(value);
  const isLopsided =
    property === 'border-radius'
      ? !value.includes('/') && (top !== right || bottom !== left)
      : /^(?:padding|margin|border-width)$/.test(property) && right !== left;
  if (isLopsided) {
    const logical =
      property === 'border-radius'
        ? 'border-start-start-radius and its siblings'
        : property.replace(/^border/, 'border-inline').replace(/^(padding|margin)$/, '$1-inline');
    problems.push(
      `${where(declaration)}: ${property} "${value}" gives the left and right side unlike values; use ${logical}`,
    );
  }
  if (isExempt) continue;
  const parts = value.split(/\s+(?![^(]*\))/);
  if (colorLiteral.test(value))
    problems.push(`${where(declaration)}: literal color in ${property}; use a color token`);
  if (property.endsWith('radius') && parts.some((part) => !radiusValue.test(part))) {
    problems.push(`${where(declaration)}: ${property} "${value}" is not a radius token`);
  }
  if (property === 'font-size' && !fontSizeValue.test(value)) {
    problems.push(`${where(declaration)}: font-size "${value}" is not a type token`);
  }
  if (property === 'font-weight' && !fontWeightValue.test(value)) {
    problems.push(`${where(declaration)}: font-weight "${value}" is not a weight token`);
  }
  if (property === 'font' && !isTokenFont(value)) {
    problems.push(`${where(declaration)}: font "${value}" is not a type token shorthand`);
  }
  // Line boxes grow with the rem type; a code view keeps its lines on a fixed grid (UIC-LABS-3.5).
  const lineHeight = property === 'font' ? value.match(/\/\s*([\w.%+-]+)/)?.[1] : value;
  if (
    /^(?:font|line-height)$/.test(property) &&
    /^[\d.]+px$/.test(lineHeight ?? '') &&
    !declaration.isMono
  ) {
    problems.push(
      `${where(declaration)}: line height "${lineHeight}" in px outside a code view; use a unitless or rem line height`,
    );
  }
  // Single-line inputs and option rows sit on the control scale, which grows with the root size. A
  // height built on a token (less a border) follows the scale; multi-line fields grow with content.
  if (
    /^(?:min-)?height$/.test(property) &&
    /\d+px/.test(value) &&
    !/var\(--ref-/.test(value) &&
    !/\[data-multiline\]/.test(selector) &&
    /(?:\binput|__(?:search-)?input|__option|__editor)(?![\w-])[^\s>+~]*$/.test(selector)
  ) {
    problems.push(
      `${where(declaration)}: ${property} "${value}" sizes an input or option row in px; use --ref-control-height-<size>`,
    );
  }
  // A box that sets the size of its text grows with it, so its height, and the width of one no wider
  // than a few letters, is in rem; a whole component keeps its width (UIC-LABS-3.14).
  if (
    declaration.setsType &&
    (property === 'height' || property === 'width') &&
    /^[\d.]+px$/.test(value) &&
    (property === 'height' || Number.parseFloat(value) < 100)
  ) {
    problems.push(
      `${where(declaration)}: ${property} "${value}" fixes the box of text in px; use rem, which grows with the font size`,
    );
  }
  if (
    /^(?:transition|animation)(?:-duration|-delay)?$/.test(property) &&
    literalDuration.test(value.replace(/^0s$/, ''))
  ) {
    problems.push(
      `${where(declaration)}: literal duration in ${property}; use --ref-duration or --ref-duration-fast`,
    );
  }
  if (/^(?:outline|box-shadow)$/.test(property) && /\dpx\s+\w*\s*var\(--ref-focus\)/.test(value)) {
    problems.push(
      `${where(declaration)}: ${property} builds a focus ring by hand; use a --ref-focus-* token`,
    );
  }
  // Shared constructs live once in the base: pinned glyph sizes, hidden text and hidden scrollbars.
  if (
    /\.ui-glyph(?![\w-])[^\s>+~]*$/.test(selector) &&
    /^(?:min-|max-)?(?:width|height|inline-size|block-size)$/.test(property) &&
    /\d+px/.test(value)
  ) {
    problems.push(
      `${where(declaration)}: ${property} "${value}" pins a glyph by hand; use a --ref-icon-size-* token`,
    );
  }
  // In-page parts stack from 0 to 4; overlays take their z-index from the layer scale (base.css).
  if (property === 'z-index' && /^\d+$/.test(value) && Number(value) > 4) {
    problems.push(
      `${where(declaration)}: z-index ${value} is above the in-page scale (0 to 4); portal the part onto an overlay layer`,
    );
  }
  const isShared = declaration.file === 'base.css';
  if (!isShared && property === 'clip-path' && value === 'inset(50%)') {
    problems.push(
      `${where(declaration)}: visually hidden by hand; add the selector to the shared list in base.css`,
    );
  }
  if (!isShared && property === 'scrollbar-width' && value === 'none') {
    problems.push(
      `${where(declaration)}: a scrollbar hidden by hand; add the selector to the shared list in base.css`,
    );
  }
  if (
    property === 'opacity' &&
    /\[data-(?:disabled|dragging)\]/.test(declaration.stateContext) &&
    !/^(?:1|var\(--ref-.*\))$/.test(value)
  ) {
    problems.push(
      `${where(declaration)}: opacity for a disabled or dragged state; use --ref-disabled-opacity or --ref-dragging-opacity`,
    );
  }
  // A selected or current item shows its state with a fill; an accent frame reads as a stray focus
  // mark. A control the accent fills when on keeps a border in its fill (UIC-LABS-3.13).
  if (
    /\[data-(?:selected|current)\]/.test(lastCompound(selector.replaceAll(/:not\([^)]*\)/g, ''))) &&
    /^(?:border(?:-[a-z]+)*-color|outline(?:-color)?|box-shadow)$/.test(property) &&
    /var\(--ref-accent(?:-ink)?\)/.test(value) &&
    !declaration.isAccentFill
  ) {
    problems.push(
      `${where(declaration)}: ${property} frames a selected or current item in the accent; mark it with a fill`,
    );
  }
  const isDirtyRule = /\[data-dirty\]/.test(declaration.stateContext);
  const dirtyMark = { 'border-color': 'var(--ref-dirty)', outline: 'var(--ref-dirty-outline)' };
  if (
    isDirtyRule &&
    /^(?:border(?!-[a-z-]*radius)|outline(?!-offset)|box-shadow)/.test(property) &&
    dirtyMark[property] !== value
  ) {
    problems.push(
      `${where(declaration)}: a dirty field marks its whole frame; use border-color: var(--ref-dirty) or outline: var(--ref-dirty-outline)`,
    );
  }
}

// Containers: every container is named after its component and every query names the container it
// reads, so a query never resolves against an unrelated ancestor (UIC-LABS-3.1).
for (const declaration of declarations) {
  if (declaration.property === 'container-type') {
    problems.push(
      `${where(declaration)}: an unnamed container; write container: ui-<component> / ${declaration.value}`,
    );
  }
}
// A browser drops a pseudo-element inside these functions, so its part of the rule never applies.
const pseudoElementInside = /:(?:is|where|not|has)\((?:[^()]|\([^()]*\))*::/;
for (const { file, tree } of stylesheets) {
  tree.walkRules((rule) => {
    if (pseudoElementInside.test(cssSyntax(rule.selector)))
      problems.push(
        `labs/reference/${file}:${rule.positionBy().line}: a pseudo-element inside :is(), :where(), :not() or :has() never matches; give it a selector of its own`,
      );
    // Such a rule makes every change under a watched element restyle all of it (UIC-LABS-3.16).
    for (const selector of writtenOutSelectors(rule)) {
      if (drawsUnnamedAfterHas(cssSyntax(selector)))
        problems.push(
          `labs/reference/${file}:${rule.positionBy().line}: "${selector}" draws an unnamed element after :has(); name it by a class, an attribute or a tag`,
        );
    }
  });
  tree.walkAtRules(/^(?:container|media)$/i, (rule) => {
    const params = cssSyntax(rule.params).trim();
    const at = `labs/reference/${file}:${rule.positionBy().line}`;
    // Query thresholds share one unit, rem, with the type and control scales (UIC-LABS-3.7).
    if (/\d+(?:\.\d+)?px\b/i.test(params)) problems.push(`${at}: a query threshold in px; use rem`);
    if (rule.name.toLowerCase() === 'container' && !/^ui-[\w-]+\s/.test(params))
      problems.push(`${at}: a container query without a name; write @container ui-<component> (…)`);
  });
}

// Controls: a height from the control scale names the scale step of the rule's own size, and the
// size variants of an element whose height comes from the scale take theirs from it too.
const heightProperty = /^(?:height|min-height|block-size)$/;
const sizeAttribute = /\[data-size='(\w+)'\]/;
const controlHeight = /var\(--ref-control-height-(\w+)\)/g;
const withoutSize = (selector) => selector.replaceAll(/\[data-size='\w+'\]/g, '');
const scaledElements = new Set(
  declarations
    .filter(
      ({ selector, property, value }) =>
        heightProperty.test(property) &&
        /--ref-control-height-/.test(value) &&
        !sizeAttribute.test(selector),
    )
    .map(({ file, selector }) => `${file}|${selector}`),
);
for (const declaration of declarations) {
  const { file, selector, property, value } = declaration;
  const size = sizeAttribute.exec(selector)?.[1];
  if (!size || !heightProperty.test(property)) continue;
  const steps = [...value.matchAll(controlHeight)].map((match) => match[1]);
  if (steps.some((step) => step !== size)) {
    problems.push(
      `${where(declaration)}: a ${size} control takes --ref-control-height-${size}, not --ref-control-height-${steps.find((step) => step !== size)}`,
    );
  }
  if (steps.length === 0 && scaledElements.has(`${file}|${withoutSize(selector)}`)) {
    problems.push(
      `${where(declaration)}: ${property} "${value}" sizes a control off the scale; use var(--ref-control-height-${size})`,
    );
  }
}

// Every custom property is an authored token (`--ref-*`), a measured property a component publishes
// (`--ui-*`, declared by a spec) or an interop variable of a third-party engine, kept to its partial.
// Authored tokens are defined, used, scoped by name and not a literal copy of another.
const measured = new Set(
  readdirSync(specsDir)
    .filter((file) => file.endsWith('.md'))
    .flatMap((file) =>
      [
        ...readFileSync(join(specsDir, file), 'utf8').matchAll(
          /^\|\s*`(--ui-[\w-]+)`\s*\|\s*property\s*\|/gm,
        ),
      ].map((match) => match[1]),
    ),
);
const reactAriaDisclosure = ['disclosure.css', 'chat.css'];
const pdfTextLayer = ['pdf-viewer.css'];
const interop = new Map([
  // React Aria's DisclosurePanel measures its content's height.
  ['--disclosure-panel-height', reactAriaDisclosure],
  // PDF.js sizes and turns each text run of its text layer from these.
  ['--total-scale-factor', pdfTextLayer],
  ['--scale-round-x', pdfTextLayer],
  ['--scale-round-y', pdfTextLayer],
  ['--min-font-size', pdfTextLayer],
  ['--font-height', pdfTextLayer],
  ['--scale-x', pdfTextLayer],
  ['--rotate', pdfTextLayer],
]);
const defined = new Map();
for (const declaration of declarations) {
  if (!declaration.property.startsWith('--')) continue;
  const entries = defined.get(declaration.property) ?? [];
  entries.push(declaration);
  defined.set(declaration.property, entries);
}
const used = new Map();
for (const { file, tree } of stylesheets) {
  tree.walk((node) => {
    let text;
    if (node.type === 'decl') {
      text = node.prop + (node.raws.between ?? ':') + (node.raws.value?.raw ?? node.value);
    } else if (node.type === 'atrule') {
      text = '@' + node.name + (node.raws.afterName ?? '') + (node.raws.params?.raw ?? node.params);
    } else return;
    for (const match of cssSyntax(text).matchAll(/(?<![\w-])var\(\s*(--[\w-]+)\s*(?=[,)])/gi)) {
      const places = used.get(match[1]) ?? [];
      places.push({ file, line: node.positionInside(match.index).line });
      used.set(match[1], places);
    }
  });
}
const baseTokens = new Set(
  [...defined].flatMap(([name, entries]) =>
    name.startsWith('--ref-') && entries.some((entry) => entry.file === 'base.css') ? [name] : [],
  ),
);

const occurrences = new Map(used);
for (const [name, entries] of defined)
  occurrences.set(name, [...(occurrences.get(name) ?? []), ...entries]);
for (const [name, places] of occurrences) {
  if (name.startsWith('--ref-')) continue;
  const at = where(places[0]);
  const definitions = defined.get(name);
  const partials = interop.get(name);
  if (name.startsWith('--ui-')) {
    if (!measured.has(name))
      problems.push(`${at}: ${name} is not a measured property any spec declares`);
    if (definitions)
      problems.push(
        `${where(definitions[0])}: ${name} is published by a component; the stylesheet only reads it`,
      );
  } else if (partials) {
    const stray = places.find((place) => !partials.includes(place.file));
    if (stray)
      problems.push(
        `${where(stray)}: ${name} belongs to a third-party engine; use it only in ${partials.join(', ')}`,
      );
  } else {
    problems.push(`${at}: ${name} is outside the reference namespaces; name it --ref-<owner>-…`);
  }
}
for (const [name, uses] of used) {
  if (name.startsWith('--ref-') && !defined.has(name))
    problems.push(`${where(uses[0])}: ${name} is used but never defined`);
}
for (const [name, entries] of defined) {
  if (!name.startsWith('--ref-')) continue;
  if (!used.has(name)) problems.push(`${where(entries[0])}: ${name} is defined but never used`);
  if (baseTokens.has(name)) continue;
  const owners = new Set(entries.map((entry) => entry.file.replace(/\.css$/, '')));
  for (const owner of owners) {
    if (!name.startsWith(`--ref-${owner}-`)) {
      problems.push(
        `${where(entries[0])}: ${name} is scoped to ${owner}.css, so it is named --ref-${owner}-…`,
      );
    }
  }
}

// Literal duplicates: two base tokens holding the same literal in every theme.
const themeValue = (name, theme) => {
  const entries = defined.get(name).filter((entry) => entry.file === 'base.css');
  const dark = entries.find((entry) => entry.selector.includes("data-theme='dark'"));
  const light = entries.find((entry) => !entry.selector.includes('data-theme'));
  return (theme === 'dark' && dark ? dark : light)?.value;
};
const seen = new Map();
for (const name of baseTokens) {
  const light = themeValue(name, 'light');
  if (!light || /var\(/.test(light) || !colorLiteral.test(light)) continue;
  const key = `${light}|${themeValue(name, 'dark')}`;
  if (seen.has(key))
    problems.push(`${name} repeats the value of ${seen.get(key)} in both themes; alias it`);
  else seen.set(key, name);
}

const uniqueProblems = [...new Set(problems)];
reportProblems(uniqueProblems, {
  heading: `${uniqueProblems.length} reference token problem(s)`,
  success: `${stylesheets.length} reference stylesheets use ${baseTokens.size} base tokens consistently.`,
});
