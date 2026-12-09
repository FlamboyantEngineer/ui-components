// The allowlist that decides which SVG elements, attributes and values survive parsing
// (specs/SVG-MARKUP.md, UIC-SVG-MARKUP-1.2). Markup is untrusted: anything not listed is dropped.
import type { MarkupAttributes } from '../../utils/markup.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
const xlinkNamespace = 'http://www.w3.org/1999/xlink';

function byLowerCase(names: string): ReadonlyMap<string, string> {
  return new Map(
    names
      .split(/\s+/)
      .filter(Boolean)
      .map((name) => [name.toLowerCase(), name]),
  );
}

/** Drawing elements kept, keyed by lower-case name, valued by their SVG spelling. */
const drawingElements = byLowerCase(`
  svg g defs symbol use view switch title desc
  path rect circle ellipse line polyline polygon image
  text tspan textPath
  linearGradient radialGradient stop pattern clipPath mask marker
  filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix
  feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB
  feFuncG feFuncR feGaussianBlur feMerge feMergeNode feMorphology feOffset fePointLight
  feSpecularLighting feSpotLight feTile feTurbulence
`);

/** SMIL animation elements kept when they animate a kept, non-link attribute. */
const animationElements = byLowerCase('animate animateMotion animateTransform set mpath');

/** Elements unwrapped: the element goes, its content stays in its place. */
const unwrappedElements: ReadonlySet<string> = new Set(['a']);

/** Elements whose content is text only; any element inside them is dropped with its content. */
const textOnlyElements: ReadonlySet<string> = new Set(['title', 'desc']);

/** Presentation properties, kept as attributes and as `style` declarations. */
const presentationNames = `
  alignment-baseline baseline-shift clip-path clip-rule color color-interpolation
  color-interpolation-filters direction display dominant-baseline fill fill-opacity fill-rule
  filter flood-color flood-opacity font-family font-size font-size-adjust font-stretch font-style
  font-variant font-weight image-rendering isolation letter-spacing lighting-color marker-end
  marker-mid marker-start mask mask-type mix-blend-mode opacity overflow paint-order
  shape-rendering stop-color stop-opacity stroke stroke-dasharray stroke-dashoffset
  stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-width text-anchor
  text-decoration text-rendering transform transform-box transform-origin unicode-bidi
  vector-effect visibility word-spacing writing-mode
`;

/** Attributes kept on kept elements, keyed by lower-case name, valued by their SVG spelling. */
const drawingAttributes = byLowerCase(`
  ${presentationNames}
  id class lang style xml:lang xml:space xmlns xmlns:xlink version
  x y x1 y1 x2 y2 cx cy r rx ry fx fy fr dx dy width height d points pathLength viewBox
  preserveAspectRatio gradientUnits gradientTransform spreadMethod offset patternUnits
  patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits markerUnits
  markerWidth markerHeight refX refY orient rotate textLength lengthAdjust startOffset method
  spacing side href xlink:href
  in in2 result stdDeviation mode type values tableValues slope intercept amplitude exponent
  offset k1 k2 k3 k4 operator radius baseFrequency numOctaves seed stitchTiles scale
  xChannelSelector yChannelSelector filterUnits primitiveUnits order kernelMatrix divisor bias
  targetX targetY edgeMode kernelUnitLength preserveAlpha surfaceScale specularConstant
  specularExponent diffuseConstant azimuth elevation z pointsAtX pointsAtY pointsAtZ
  limitingConeAngle
  attributeName attributeType begin dur end min max restart repeatCount repeatDur calcMode
  keyTimes keySplines keyPoints from to by additive accumulate path
`);

/** Attributes no animation may target: links, styles, and the animation's own wiring. */
const unanimatableAttributes: ReadonlySet<string> = new Set([
  'href',
  'xlink:href',
  'style',
  'class',
  'id',
  'xmlns',
  'xmlns:xlink',
  'attributename',
]);

/** Attributes holding names or prose rather than drawing values, exempt from the value check. */
const freeTextAttribute = /^(?:id|class|lang|xml:lang|aria-.+)$/;

/**
 * The ARIA attributes a drawing may use to name or hide its parts. Other `aria-*`, every `data-*`
 * and most roles are dropped: the library delegates presses and drags through those attributes
 * (`closest('[data-key]')`, `[role="row"]`), so a drawing must not carry them.
 */
const labellingAttributes: ReadonlySet<string> = new Set([
  'aria-label',
  'aria-labelledby',
  'aria-describedby',
  'aria-hidden',
]);

/** Roles a part of a drawing may take: an image, a graphic, or nothing. */
const drawingRoles: ReadonlySet<string> = new Set([
  'img',
  'graphics-document',
  'graphics-object',
  'graphics-symbol',
  'presentation',
  'none',
]);

/** Functions a `begin` or `end` item may use (`id.repeat(2)`, `accessKey(s)`). */
const timingFunctions: ReadonlySet<string> = new Set(['repeat', 'accesskey']);

/**
 * Root attributes the component and its caller own, and those that would let the drawing paint
 * outside its box or over the page (overflow, transforms, filters, masks, clips, opacity).
 */
const rootOwnedAttribute =
  /^(?:class|style|width|height|role|focusable|tabindex|id|aria-.+|data-.+|overflow|transform|transform-origin|transform-box|filter|mask|clip-path|opacity)$/i;

/** CSS functions a value may use; `url()` only for a fragment in the same drawing. */
const allowedFunctions: ReadonlySet<string> = new Set(
  `url rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix var calc min max clamp
   translate translatex translatey translate3d rotate scale scalex scaley skew skewx skewy matrix
   cubic-bezier steps`.split(/\s+/),
);

const presentationProperties: ReadonlySet<string> = new Set(presentationNames.split(/\s+/));
const urlStart = /url\s*\(\s*/iy;
const rasterDataUrl = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[\w+/=\s]*$/i;

/** The end of a `url()` argument starting at `start`, with its target, or null when malformed. */
function readUrl(value: string, start: number): { end: number; target: string } | null {
  const quote = value[start];
  if (quote === '"' || quote === "'") {
    const close = value.indexOf(quote, start + 1);
    if (close === -1) return null;
    const paren = /\s*\)/y;
    paren.lastIndex = close + 1;
    if (!paren.test(value)) return null;
    return { end: paren.lastIndex, target: value.slice(start + 1, close) };
  }
  const close = value.indexOf(')', start);
  if (close === -1) return null;
  const target = value.slice(start, close).trimEnd();
  if (/[\s"'(]/.test(target)) return null;
  return { end: close + 1, target };
}

/**
 * Every `url()` target in a value, or null when the value cannot be read unambiguously: an
 * unterminated string or `url()`, unbalanced brackets, or a malformed `url()` argument. Browsers
 * recover a value cut short at its end, so an unclosed `url(` would still load.
 */
function readUrlTargets(value: string): string[] | null {
  const targets: string[] = [];
  let depth = 0;
  let index = 0;
  while (index < value.length) {
    urlStart.lastIndex = index;
    if (urlStart.test(value)) {
      const url = readUrl(value, urlStart.lastIndex);
      if (url === null) return null;
      targets.push(url.target);
      index = url.end;
      continue;
    }
    const char = value[index];
    if (char === '"' || char === "'") {
      const close = value.indexOf(char, index + 1);
      if (close === -1) return null;
      index = close + 1;
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (depth < 0) return null;
    index += 1;
  }
  return depth === 0 ? targets : null;
}

/**
 * The names of the functions a value calls (`rgb` in `rgb(0 0 0)`), lower-cased: for each `(`, the
 * word before it, starting at its first letter or hyphen. Read backwards from each bracket, so a
 * long word with no bracket costs one pass instead of one pass per character.
 */
function readFunctionNames(value: string): string[] {
  const names: string[] = [];
  for (let paren = value.indexOf('('); paren !== -1; paren = value.indexOf('(', paren + 1)) {
    let end = paren;
    while (end > 0 && /\s/.test(value[end - 1] ?? '')) end -= 1;
    let start = end;
    while (start > 0 && /[\w-]/.test(value[start - 1] ?? '')) start -= 1;
    const word = value.slice(start, end);
    const first = word.search(/[a-z-]/i);
    if (first !== -1) names.push(word.slice(first).toLowerCase());
  }
  return names;
}

/** A value that loads nothing and runs nothing: known functions, and `url()` of a fragment only. */
function isSafeValue(value: string): boolean {
  if (/[\\<>]|\/\*|@|javascript:|expression\s*\(/i.test(value)) return false;
  if (!readFunctionNames(value).every((name) => allowedFunctions.has(name))) return false;
  const targets = readUrlTargets(value);
  return targets !== null && targets.every((target) => target.startsWith('#'));
}

/** A `begin` or `end` list of clock values, element events and timing functions only. */
function isSafeTiming(value: string): boolean {
  if (/[\\<>"'@]|\/\*|javascript:/i.test(value)) return false;
  return readFunctionNames(value).every((name) => timingFunctions.has(name));
}

/** A link to a fragment of the same drawing; `<image>` may also embed a raster data URL. */
function isSafeLink(tag: string, value: string): boolean {
  const link = value.trim();
  if (link.startsWith('#')) return isSafeValue(link);
  return tag === 'image' && rasterDataUrl.test(link);
}

/**
 * A `style` attribute keeping only presentation and custom-property declarations. Property names
 * are lower-cased, but a custom property's name is case-sensitive, so it keeps its spelling.
 */
function filterStyle(css: string): string {
  const kept: string[] = [];
  for (const declaration of css.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon === -1) continue;
    const name = declaration.slice(0, colon).trim();
    const isCustom = name.startsWith('--');
    const property = isCustom ? name : name.toLowerCase();
    const value = declaration.slice(colon + 1).trim();
    const unprefixed = property.replace(/^-(?:webkit|moz|ms|o)-/, '');
    const isKnown = isCustom || presentationProperties.has(unprefixed);
    if (isKnown && value && isSafeValue(value)) kept.push(`${property}: ${value}`);
  }
  return kept.join('; ');
}

/** Library hook classes (`ui-…`) are not the drawing's to claim. */
function filterClassName(value: string): string {
  return value
    .split(/\s+/)
    .filter((token) => token && !token.startsWith('ui-'))
    .join(' ');
}

function isSafeNamespace(name: string, value: string): boolean {
  if (name === 'xmlns') return value === svgNamespace;
  return name !== 'xmlns:xlink' || value === xlinkNamespace;
}

/** The kept spelling of an attribute, or null when the policy drops it. */
function toKeptName(name: string): string | null {
  const lower = name.toLowerCase();
  if (labellingAttributes.has(lower) || lower === 'role') return lower;
  return drawingAttributes.get(lower) ?? null;
}

/** The SVG spelling of a kept drawing or animation element, or null when it is dropped. */
export function toSvgTag(tag: string): string | null {
  const lower = tag.toLowerCase();
  return drawingElements.get(lower) ?? animationElements.get(lower) ?? null;
}

/** Whether an element is removed while its content stays (`<a>`). */
export function isUnwrappedSvgTag(tag: string): boolean {
  return unwrappedElements.has(tag.toLowerCase());
}

/** Whether an element holds text only (`<title>`, `<desc>`). */
export function isTextOnlySvgTag(tag: string): boolean {
  return textOnlyElements.has(tag.toLowerCase());
}

/** Whether the markup's root may not keep its own `name` attribute (UIC-SVG-MARKUP-2.2). */
export function isRootOwnedSvgAttribute(name: string): boolean {
  return rootOwnedAttribute.test(name);
}

function readAttribute(attributes: Readonly<Record<string, string>>, name: string) {
  return Object.entries(attributes).find(([written]) => written.toLowerCase() === name)?.[1];
}

/**
 * Whether a kept element is an animation the policy refuses: it targets a link, a style or an
 * attribute the policy drops, or its `end` is refused, which would let it run longer than written.
 */
export function isRefusedAnimation(tag: string, attributes: Readonly<Record<string, string>>) {
  if (!animationElements.has(tag.toLowerCase())) return false;
  const end = readAttribute(attributes, 'end');
  if (end !== undefined && !isSafeTiming(end)) return true;
  const target = readAttribute(attributes, 'attributename');
  if (target === undefined) return false;
  const name = target.trim().toLowerCase();
  return unanimatableAttributes.has(name) || toKeptName(name) === null;
}

/**
 * Whether an animation written directly in the root `<svg>` is refused. Without a kept link (one
 * that `filterValue` does not drop) it targets the root, so it may not change what the root's own attributes may not (UIC-SVG-MARKUP-2.2): a
 * root-owned attribute, or a motion or transform, which move the root.
 */
export function isRefusedRootAnimation(
  tag: string,
  attributes: Readonly<Record<string, string>>,
): boolean {
  const lower = tag.toLowerCase();
  if (!animationElements.has(lower) || lower === 'mpath') return false;
  // A link the policy drops leaves the animation targeting the root, so only a kept link counts.
  const links = [readAttribute(attributes, 'href'), readAttribute(attributes, 'xlink:href')];
  if (links.some((link) => link !== undefined && isSafeLink(lower, link))) return false;
  if (lower === 'animatemotion' || lower === 'animatetransform') return true;
  const target = readAttribute(attributes, 'attributename')?.trim() ?? '';
  return isRootOwnedSvgAttribute(target);
}

function filterRole(value: string): string | null {
  const role = value.trim().toLowerCase();
  return drawingRoles.has(role) ? role : null;
}

/** No `begin` means "now", so a refused `begin` becomes `indefinite` and never starts. */
function filterTiming(name: 'begin' | 'end', value: string): string | null {
  if (isSafeTiming(value)) return value;
  return name === 'begin' ? 'indefinite' : null;
}

/** The kept value of one kept attribute, or null when the policy drops it. */
function filterValue(tag: string, name: string, value: string): string | null {
  switch (name) {
    case 'href':
    case 'xlink:href':
      return isSafeLink(tag.toLowerCase(), value) ? value : null;
    case 'class':
      return filterClassName(value) || null;
    case 'style':
      return filterStyle(value) || null;
    case 'role':
      return filterRole(value);
    case 'begin':
    case 'end':
      return filterTiming(name, value);
    default:
      return freeTextAttribute.test(name) || isSafeValue(value) ? value : null;
  }
}

/** The attributes the policy keeps, in their SVG spelling, with unsafe values dropped. */
export function filterSvgAttributes(
  tag: string,
  attributes: Readonly<Record<string, string>>,
): MarkupAttributes {
  const kept: MarkupAttributes = {};
  for (const [written, value] of Object.entries(attributes)) {
    const name = toKeptName(written);
    if (name === null || Object.hasOwn(kept, name)) continue;
    if (!isSafeNamespace(name, value)) continue;
    const filtered = filterValue(tag, name, value);
    if (filtered !== null) kept[name] = filtered;
  }
  return kept;
}
