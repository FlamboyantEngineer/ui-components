import { useState } from 'react';
import { Icon } from '../../src/components/icon/icon.js';
import { SvgMarkup } from '../../src/components/svg-markup/svg-markup.js';
import { LabSection, mountLab, namesOf, StateMatrix } from './chrome/index.js';
import { SvgParseSection } from './svg-markup-parse-cases.js';

const svgNamespace = 'xmlns="http://www.w3.org/2000/svg"';

const markups = ['outline', 'solid', 'multi-path', 'gradient'] as const;

const iconSizes = { 'icon sm': 'sm', 'icon md': 'md', 'icon lg': 'lg' } as const;
const placements = ['standalone', ...namesOf(iconSizes)] as const;

const unsafeMarkup = `<svg ${svgNamespace} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" onload="window.unsafe = true"><script>window.unsafe = true</script><a href="javascript:window.unsafe = true"><rect x="4" y="4" width="16" height="16" rx="3"/></a></svg>`;

const attack = 'window.unsafe = true';

/** A drawing that tries to hide the page's own status mark through a fragment reference. */
const hostReferenceMarkup = `<svg ${svgNamespace} viewBox="0 0 24 24"><set href="#lab-host-status" attributeName="opacity" to="0" begin="0s" dur="indefinite"/><use href="#lab-host-status"/><circle cx="12" cy="12" r="4" fill="url(#lab-host-paint)"/></svg>`;

/**
 * A drawing whose animation starts on a click of its own numeric or accented elements, and also
 * names page buttons with such IDs, which must not start it.
 */
const timedMarkup = `<svg ${svgNamespace} viewBox="0 0 24 24"><rect id="7" width="10" height="24" fill="#64748b"/><rect id="ñu" x="14" width="10" height="24" fill="#2563eb"><set attributeName="fill" to="#db2777" begin="7.click; ñu.click+0s; 17.click; ñandú.click" dur="indefinite"/></rect></svg>`;

/** A label of two spans separated by a space, as drawing tools export text. */
const labelMarkup = `<svg ${svgNamespace} viewBox="0 0 48 24">
  <text x="2" y="15" font-size="9" fill="currentColor"><tspan>Orchard</tspan> <tspan>map</tspan></text>
</svg>`;

/** Mixed-case design tokens, defined on a group and inherited by its shapes. */
const tokenMarkup = `<svg ${svgNamespace} viewBox="0 0 24 24"><g style="--Leaf: #16a34a; --leaf: #dc2626; --leafShade: var(--Leaf)"><circle cx="8" cy="12" r="6" style="fill: var(--leafShade, #dc2626)"/><circle cx="17" cy="12" r="5" style="fill: var(--leaf)"/></g></svg>`;

/** Two drawings that both name their gradient `tone`, with different colors. */
const toneMarkup = (color: string, reference = 'url(#tone)') =>
  `<svg ${svgNamespace} viewBox="0 0 24 24"><defs><linearGradient id="tone"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}"/></linearGradient></defs><rect width="24" height="24" fill="${reference}"/></svg>`;

/** Adversarial drawings: each would run script or load a remote resource if rendered unfiltered. */
const adversarialMarkups = {
  'iframe in description': `<desc><iframe srcdoc="&lt;script&gt;parent.${attack}&lt;/script&gt;"></iframe></desc>`,
  'image in title': `<title><img src="x" onerror="${attack}"/></title>`,
  'foreign object': `<foreignObject width="24" height="24"><img src="x" onerror="${attack}"/></foreignObject>`,
  'style import': `<style>@import url(https://remote.invalid/sheet.css);</style>`,
  'script link': `<a href="javascript:${attack}"><rect width="4" height="4"/></a>`,
  'remote use': `<use href="https://remote.invalid/sprite.svg#icon"/><use href="data:image/svg+xml,&lt;svg onload='${attack}'/&gt;"/>`,
  'animated link': `<a><set attributeName="href" to="javascript:${attack}"/><rect width="4" height="4"/></a>`,
  'remote image': `<image href="https://remote.invalid/tile.png" width="4" height="4"/><feImage href="https://remote.invalid/tile.png"/>`,
  'remote paint': `<rect width="4" height="4" fill="url(https://remote.invalid/paint.svg#p)" style="fill: url(https://remote.invalid/a.svg#p)"/>`,
  'unclosed paint': `<rect width="4" height="4" fill="url(https://remote.invalid/paint.svg#g" stroke="url('https://remote.invalid/paint.svg#g'" style="--tone: url(https://remote.invalid/a.svg#p"/>`,
  'HTML breakout': `<html:iframe src="javascript:${attack}"/><p><img src="x" onerror="${attack}"/></p>`,
  'CDATA in description': `<desc><![CDATA[</desc><img src="x" onerror="${attack}">]]></desc>`,
  'event handler': `<circle cx="12" cy="12" r="4" onload="${attack}" onclick="${attack}"/>`,
  'root animation': `<set attributeName="overflow" to="visible"/><animateTransform attributeName="transform" type="scale" to="20" dur="1s" fill="freeze"/><animate attributeName="opacity" to="0.6" dur="1s" fill="freeze"/><rect width="9999" height="9999" opacity="0.2"/>`,
  'root animation with dropped link': `<animateTransform href="https://remote.invalid/a" attributeName="transform" type="translate" from="0" to="500" dur="1s" fill="freeze"/><set xlink:href="javascript:${attack}" attributeName="opacity" to="0"/><rect width="24" height="24" opacity="0.2"/>`,
  'press hijack': `<path d="M4 4h16v16H4Z" data-key="other" data-edge="start" role="row" aria-selected="true"/>`,
} satisfies Record<string, string>;

/** A small registry of drawings kept as markup strings, as a host icon registry would. */
const registry = {
  outline: `<svg ${svgNamespace} fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><circle cx="12" cy="12" r="9"/><path stroke-linecap="round" d="M12 8v8M8 12h8"/></svg>`,
  solid: `<svg ${svgNamespace} viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" clip-rule="evenodd" d="M4 4h16v16H4Zm5 5v6h6V9Z"/></svg>`,
  'multi-path': `<svg ${svgNamespace} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 11 4 4 10-10"/><path d="M5 20h14"/></svg>`,
  gradient: `<svg ${svgNamespace} viewBox="0 0 24 24"><defs><linearGradient id="sunrise" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f59e0b"/><stop offset="1" stop-color="#db2777"/></linearGradient></defs><circle cx="12" cy="12" r="9" fill="url(#sunrise)"/></svg>`,
} satisfies Record<string, string>;

/** A drawing whose label changes on every press, while its markup, and so its parse, stays. */
function RerenderDemo() {
  const [count, setCount] = useState(0);
  return (
    <p data-lab-rerender="">
      <button type="button" onClick={() => setCount((value) => value + 1)}>
        Mark sunrise as seen
      </button>{' '}
      <SvgMarkup markup={registry.gradient ?? ''} label={`Sunrise, seen ${count} times`} />
    </p>
  );
}

mountLab(
  <>
    <LabSection
      title="Sources by placement"
      description="Each drawing preserves its elements and groups, on its own (24px in the reference sheet) and inside Icon at every size."
    >
      <StateMatrix
        axes={{ markup: markups, placement: placements }}
        render={({ markup, placement }) => {
          const source = registry[markup] ?? '';
          if (placement === 'standalone') return <SvgMarkup markup={source} />;
          const size = iconSizes[placement];
          return (
            <Icon size={size}>
              <SvgMarkup markup={source} />
            </Icon>
          );
        }}
      />
    </LabSection>
    <LabSection
      title="Accessibility"
      description="Decorative by default. Standalone drawings take a label; inside Icon, the Icon is labelled."
    >
      <StateMatrix
        axes={{ naming: ['decorative', 'labelled'], placement: ['standalone', 'icon'] }}
        render={({ naming, placement }) => {
          const source = registry.outline ?? '';
          const label = naming === 'labelled' ? 'Add city' : undefined;
          return placement === 'standalone' ? (
            <SvgMarkup markup={source} label={label} />
          ) : (
            <Icon label={label}>
              <SvgMarkup markup={source} />
            </Icon>
          );
        }}
      />
    </LabSection>
    <LabSection
      title="Text"
      description="Whitespace inside text stays, so words in separate spans keep their space; indentation between other elements is dropped."
    >
      <SvgMarkup markup={labelMarkup} label="Orchard map label" />
    </LabSection>
    <LabSection
      title="Design tokens"
      description="Custom property names keep their case: --Leaf (green) and --leaf (red) are two tokens, and shapes inherit them from their group."
    >
      <SvgMarkup markup={tokenMarkup} label="Leaf tokens" />
    </LabSection>
    <LabSection
      title="Isolated references"
      description="Each drawing's IDs are its own: a reference to the page or another drawing is dropped, and drawings that reuse an ID keep their own gradients, including the green one written url( #tone ) with spaces. Animation timing reaches the drawing's own numeric and accented IDs, never the page's buttons."
    >
      <p data-lab-host="">
        Page status:{' '}
        <svg width="24" height="24" role="img" aria-label="Page status">
          <rect id="lab-host-status" width="24" height="24" fill="green" />
        </svg>{' '}
        Drawing: <SvgMarkup markup={hostReferenceMarkup} label="Drawing aimed at the page" />
      </p>
      <p data-lab-timing="">
        <button type="button" id="17">
          Page button 17
        </button>{' '}
        <button type="button" id="ñandú">
          Page button ñandú
        </button>{' '}
        <SvgMarkup markup={timedMarkup} label="Drawing started by its own bars" />
      </p>
      <p data-lab-colliding="">
        <SvgMarkup markup={toneMarkup('#2563eb')} label="Blue tone" />{' '}
        <SvgMarkup markup={toneMarkup('#db2777')} label="Pink tone" />{' '}
        <SvgMarkup markup={toneMarkup('#059669', 'url( #tone )')} label="Green tone, spaced" />
      </p>
    </LabSection>
    <LabSection
      title="Re-rendering"
      description="A drawing is parsed and its references scoped once per markup string: changing its label or class renders the same drawing elements again, its gradient reference intact."
    >
      <RerenderDemo />
    </LabSection>
    <LabSection
      title="Unsafe and missing markup"
      description="Markup is untrusted: only drawing elements, attributes and fragment links survive, so nothing runs or loads. Markup without a drawing renders nothing."
    >
      <p data-lab-unsafe="">
        Sanitised: <SvgMarkup markup={unsafeMarkup} label="Sanitised square" />
      </p>
      <ul data-lab-adversarial="">
        {Object.entries(adversarialMarkups).map(([name, content]) => (
          <li key={name}>
            {name}:{' '}
            <SvgMarkup
              markup={`<svg ${svgNamespace} viewBox="0 0 24 24" fill="currentColor">${content}<circle cx="12" cy="12" r="2"/></svg>`}
              label={`Sanitised ${name}`}
            />
          </li>
        ))}
      </ul>
      <p data-lab-missing="">
        Missing: <SvgMarkup markup="" />
        (nothing)
      </p>
    </LabSection>
    <SvgParseSection />
  </>,
);
