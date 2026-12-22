# SVG Markup

`SvgMarkup` renders an SVG markup string as React elements, never through `innerHTML`, and `parseSvgMarkup` turns the markup into a plain element tree without touching the DOM, so it also runs on the server. Hosts that keep their icons as markup strings pass them to `Icon` as children: `<Icon size="sm" label="Add"><SvgMarkup markup={icons.plus} /></Icon>`.

## UIC-SVG-MARKUP-1 - Parsing

### UIC-SVG-MARKUP-1.1 - Element tree

`parseSvgMarkup` shall return the markup's root `<svg>` element as a frozen tree of elements (tag and attribute names in their SVG spelling, attributes with entities decoded) and text. Freezing a deeply nested tree shall not depend on JavaScript's call-stack depth. Comments, processing instructions and doctypes are dropped, and so is whitespace-only text outside a `<text>` element, which only indents the markup; inside one (its `tspan`, `textPath` and `a` children included) whitespace is kept as written, so words in separate spans keep their space and `xml:space="preserve"` text keeps its spacing. CDATA sections become text, an unmatched closing tag closes the nearest open element of that name, and markup without a root `<svg>` element gives `null`.

Implementation: `src/components/svg-markup/parse-svg-markup.ts`, `src/utils/markup.ts`
Verification: `src/components/svg-markup/parse-svg-markup.test.ts`, `src/components/svg-markup/svg-text-whitespace.test.tsx`, `e2e/svg-markup.spec.ts`

### UIC-SVG-MARKUP-1.2 - Unsafe content

Markup is untrusted, and the result shall be safe to render on the server and on the client. `parseSvgMarkup` shall keep only an allowlist of drawing elements (shapes, groups, `use`, `symbol`, text, gradients, patterns, clip paths, masks, markers, filter primitives, `title`, `desc`) and SMIL animations (`animate`, `animateMotion`, `animateTransform`, `set`, `mpath`), and drop every other element with its content, including `<script>`, `<style>`, `<foreignObject>`, HTML elements and namespaced elements. Links (`<a>`) are unwrapped: the link goes and its content stays. `<title>` and `<desc>` hold text only; any element inside them is dropped with its content. Checking an attribute value shall take time that grows linearly with its length, so one long value cannot stall the page.

Kept elements keep only allowlisted drawing attributes, the labelling attributes `aria-label`, `aria-labelledby`, `aria-describedby` and `aria-hidden`, and a `role` of `img`, `graphics-document`, `graphics-object`, `graphics-symbol`, `presentation` or `none` (lower-cased); event handlers, `tabindex`, every `data-*`, every other `aria-*` and other roles are dropped, whatever their case. The library finds the row, item or control a press or drag belongs to through `data-*` attributes, ARIA states and roles (`[data-key]`, `[role="row"]`), so a drawing inside a row, card or slide must not carry them. `href` and `xlink:href` keep only a link to a fragment of the same drawing (`#id`), and `<image>` may also embed a base64 PNG, JPEG, GIF, WebP or AVIF data URL. Other values are dropped when they contain `\`, `<`, `>`, `@`, `javascript:` or `expression(`, call a CSS function outside the drawing functions (colors, `var`, `calc`, transforms and the like), use `url()` for anything but a fragment, contain a CSS comment, or cannot be read unambiguously: an unterminated string or `url()`, unbalanced brackets, or an unquoted `url()` argument holding whitespace, quotes or `(`. Browsers recover a value cut short at its end, so this check covers presentation attributes, `style` declarations, custom properties and animation values alike. A `style` attribute keeps only presentation properties (with or without a vendor prefix), their names lower-cased, and custom properties whose values pass the same check, their names spelled as written since CSS custom property names are case-sensitive (`--Brand` and `--brand` are two properties). `xmlns` and `xmlns:xlink` keep only the SVG and XLink namespaces, and `class` drops library `ui-` tokens. `begin` and `end` hold timing, which may also use `repeat(n)` and `accessKey(c)` and no other function, quote, `\`, `<`, `>`, `@`, comment or `javascript:`. Since an animation without `begin` starts at once, a refused `begin` becomes `indefinite`, and an animation whose `end` is refused is dropped, so neither can start earlier or run longer than written. An animation is dropped with its content when its `attributeName` names a link, `style`, `class`, `id`, a namespace or an attribute the policy drops. Nested elements of the same name do not end a drop early.

Implementation: `src/components/svg-markup/parse-svg-markup.ts`, `src/components/svg-markup/svg-policy.ts`, `src/utils/markup.ts`
Verification: `src/components/svg-markup/parse-svg-markup.test.ts`, `src/components/svg-markup/svg-markup.test.tsx`, `src/components/svg-markup/svg-custom-properties.test.tsx`, `e2e/svg-markup.spec.ts`

### UIC-SVG-MARKUP-1.3 - Cached parsing

`parseSvgMarkup` shall cache its result by markup string and return the same tree for the same markup, `null` included, keeping the 256 most recently used entries.

Implementation: `src/components/svg-markup/parse-svg-markup.ts`, `src/utils/markup.ts`
Verification: `src/components/svg-markup/parse-svg-markup.test.ts`

### UIC-SVG-MARKUP-1.4 - Isolated references

Browsers resolve a fragment reference against the whole document, so a drawing's references shall reach only that drawing. Each rendered `SvgMarkup` shall prefix the IDs its drawing defines with a prefix of its own, taken from `useId` so server and client render the same IDs, and rewrite every reference to them: `href` and `xlink:href`, `url()` in attributes, `style` declarations and animation values, syncbase and event timing in `begin` and `end` (`id.end`, `id.click+1s`, numeric, accented and escaped IDs such as `7.click`, `ñu.end` and `a\.b.click`), and ARIA ID lists (`aria-labelledby`, `aria-describedby` and the like). Whitespace (spaces, tabs, newlines) around an unquoted `url()` ID is not part of the ID, as in CSS and the policy's own reading, so `url(#paint )` names `paint`; a quoted ID is taken whole. A reference to an ID the drawing does not define (on the host page, in another drawing, or absent) is dropped: the attribute, the `style` declaration or the ID-list token goes; an animation whose `href` names it is dropped, since without a link it would target its parent; and a `begin` left with no timing becomes `indefinite`. A timing item names an element wherever a browser would read one, whichever way it splits the offset (Chromium at the first `+` or `-`, SMIL only before a clock value) and with backslash escapes resolved; every ID it may name must be the drawing's own, and the prefix holds only word characters, so the scoped item reads the same in every browser. Clock values, `indefinite` and events on the animation's own target are kept as they are. Local gradients, clip paths, masks, `use`, `mpath` and animation keep working, and two drawings that define the same ID keep their own targets. The parsed tree, cached and shared between instances, is never changed.

Implementation: `src/components/svg-markup/svg-references.ts`, `src/components/svg-markup/svg-timing.ts`, `src/components/svg-markup/svg-markup.tsx`
Verification: `src/components/svg-markup/svg-markup.test.tsx`, `src/components/svg-markup/svg-timing.test.tsx`, `e2e/svg-markup.spec.ts`

### UIC-SVG-MARKUP-1.5 - Bounded references

A browser copies the whole target of every `<use>` and paints a pattern, mask, clip path, marker or filter again for every element that names it, so a kilobyte of groups that each point at the group before them would draw millions of elements. The references of a drawing (`href` of `use` and `pattern`, and `url()` in attributes, `style`, animation values and the custom properties they read) shall together draw at most 10,000 elements beyond those written in the markup. Each target counts with its content and everything that content references in turn, and a paint its content inherits (a fill pattern, a marker) counts for each element of that content. When a drawing passes the bound, or one of its references draws itself, every reference that draws elements is dropped as one to an undefined ID is (UIC-SVG-MARKUP-1.4), and the elements written in the markup stay. Gradients draw no elements, so references to them do not count and are kept. Counting takes time that grows linearly with the markup and does not depend on JavaScript's call-stack depth.

Implementation: `src/components/svg-markup/svg-expansion.ts`, `src/components/svg-markup/svg-references.ts`
Verification: `src/components/svg-markup/svg-expansion.test.tsx`

## UIC-SVG-MARKUP-2 - Rendering

### UIC-SVG-MARKUP-2.1 - React elements

`SvgMarkup` shall render the parsed tree as React elements, converting attribute names to React props (`class` to `className`, hyphenated names such as `stroke-width` to camel case, `xlink:href` to `xlinkHref`, `data-*` and `aria-*` unchanged) and `style` text to style objects, so the rendered markup matches the source. Large sibling lists, at the root or inside a group, shall not be limited by the runtime's function argument count. It never sets `innerHTML`. Each instance shall parse its markup and scope its references only when `markup` changes: a render that changes only its label, class or other props reuses the drawing's elements.

Implementation: `src/components/svg-markup/svg-markup.tsx`
Verification: `src/components/svg-markup/svg-markup.test.tsx`, `src/components/svg-markup/svg-markup-memo.test.tsx`, `src/components/svg-markup/svg-text-whitespace.test.tsx`, `e2e/svg-markup.spec.ts`

### UIC-SVG-MARKUP-2.2 - Root attributes

The root `<svg>` shall keep the markup's drawing attributes (`viewBox`, `fill`, `stroke`, `xmlns` and the like) and drop the markup's `class`, `style`, `width`, `height`, `id`, `role`, `focusable`, `tabindex`, `aria-*` and `data-*`, which the component and its caller own, and the root's `overflow`, `transform`, `transform-origin`, `transform-box`, `filter`, `mask`, `clip-path` and `opacity`, so untrusted markup cannot draw outside its box or over the page; inside the drawing these attributes stay. An animation written directly in the root without a link, or with only links the policy drops (UIC-SVG-MARKUP-1.4), targets the root, so it is dropped with its content when its `attributeName` names one of those root attributes, and every `animateMotion` and `animateTransform` there is dropped too; an animation linked to the root's own ID finds no target (UIC-SVG-MARKUP-1.4) and goes. The stylesheet sizes the drawing; the reference sheet uses 24 pixels on its own, and inside an `Icon` the drawing fills the icon box.

Implementation: `src/components/svg-markup/svg-markup.tsx`, `src/components/svg-markup/svg-policy.ts`, `src/components/svg-markup/parse-svg-markup.ts`, `labs/reference/svg-markup.css`
Verification: `src/components/svg-markup/svg-markup.test.tsx`, `src/components/svg-markup/parse-svg-markup.test.ts`, `e2e/svg-markup.spec.ts`

### UIC-SVG-MARKUP-2.3 - Accessibility

`SvgMarkup` without `label` shall be decorative: `aria-hidden="true"`, `focusable="false"` and no role. With `label` it shall render `role="img"` named by the label. Inside an `Icon`, the `Icon`'s `label` names the icon and the drawing stays decorative.

Implementation: `src/components/svg-markup/svg-markup.tsx`
Verification: `src/components/svg-markup/svg-markup.test.tsx`, `e2e/svg-markup.spec.ts`

### UIC-SVG-MARKUP-2.4 - Markup without a drawing

`SvgMarkup` shall render nothing when its markup has no root `<svg>` element, for example a missing registry entry.

Implementation: `src/components/svg-markup/svg-markup.tsx`
Verification: `src/components/svg-markup/svg-markup.test.tsx`, `src/components/svg-markup/svg-markup-memo.test.tsx`, `e2e/svg-markup.spec.ts`

### UIC-SVG-MARKUP-2.5 - Hooks and caller attributes

`SvgMarkup` shall carry the hook below on its root `<svg>`, append the caller's `className`, and forward caller `data-*` attributes and `id`.

Implementation: `src/components/svg-markup/svg-markup.tsx`
Verification: `src/components/svg-markup/svg-markup.test.tsx`

## Hooks

| Hook            | Kind | Values | Description                |
| --------------- | ---- | ------ | -------------------------- |
| `ui-svg-markup` | root |        | The rendered root `<svg>`. |
