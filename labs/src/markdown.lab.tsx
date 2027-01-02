import { type ReactNode, useMemo, useState } from 'react';
import { Button } from '../../src/components/button/index.js';
import {
  listMarkdownHeadings,
  Markdown,
  type MarkdownNode,
  parseMarkdown,
} from '../../src/components/markdown/index.js';
import { Outline } from '../../src/components/outline/outline.js';
import { SearchField } from '../../src/components/search-field/search-field.js';
import { TextMatchProvider } from '../../src/components/text-match/text-match.js';
import { LabSection, mountLab, namesOf, StateMatrix } from './chrome/index.js';
import { LargeInputDemo } from './large-input-demo.js';
import { MarkdownOverrideSections } from './markdown-override-cases.js';
import { StreamingDemo } from './markdown-streaming-demo.js';
import { MarkdownWideTableDemo } from './markdown-wide-table-demo.js';
import { pearDrawing } from './picture-samples.js';

const samples = {
  text: [
    '## Orchard notes',
    '',
    'Pick *ripe* fruit **gently**, never ~~in the rain~~.  ',
    'Store apples cool and pears at room temperature, as the `storage` guide says.',
    '',
    'Pack 2&nbsp;kg of fruit per crate. The label ends in a nonbreaking space:&nbsp;',
    'Keep the label with the crate.',
    '',
    'Setext heading',
    '--------------',
    '',
    String.raw`Escaped \*stars\* and entities: &copy; 2026 &mdash; Cider &amp; Co.`,
  ].join('\n'),
  lists: [
    '- Apples',
    '  - Bramley',
    '  - Cox',
    '- Pears',
    '',
    '3. Wash',
    '4. Core',
    '5. Slice',
  ].join('\n'),
  code: [
    'Run `press --batch 4`:',
    '',
    '```sh',
    'press --batch 4 --cool',
    '```',
    '',
    '    indented code',
  ].join('\n'),
  table: [
    '| Fruit | Orchard | Crates |',
    '|:------|:-------:|-------:|',
    '| Apple | North | 1,240 |',
    '| Pear | South | 86 |',
    '| Plum | East | 412 |',
  ].join('\n'),
  quote: [
    '> Apples keep for months.',
    '> > A nested remark.',
    '',
    '***',
    '',
    'After the break.',
  ].join('\n'),
  links: [
    'Read the [planting guide](/guides/planting "Planting by season"), the [seed catalogue][seeds] or',
    'the <https://example.com/orchards> page. Write to <orchard@example.com>.',
    'Only the email address in [<contact@example.com>](/contact) is clickable.',
    '',
    "[seeds]: https://example.com/seeds 'Seeds for every orchard'",
  ].join('\n'),
} as const;

const lazyLines = [
  '> Apples keep for months',
  'when stored cool.',
  '',
  '> ### Pears',
  'Pears ripen off the tree.',
  '',
  '- ```',
  '  press --cool',
  '  ```',
  'Press after the harvest.',
].join('\n');

const tabbedCode = [
  '> ```make',
  '> press:',
  '> \tpress --batch 4',
  '> ```',
  '',
  '- Then clean up:',
  '',
  '  ```make',
  '  clean:',
  '  \trm -f cider',
  '  ```',
].join('\n');

const taskList = [
  '- [x] Prune the apple trees',
  '- [ ] Order [**crates**](/supplies)',
  '- [ ] Press cider',
  '',
  '  Use the [small press](/guide) first.',
  '- Plain item',
].join('\n');

const guide = [
  '# Orchard guide',
  '',
  'This guide covers [planting](#planting), [harvest](#harvest) and [winter care](#apr%C3%A8s-r%C3%A9colte).',
  '',
  '## Planting',
  '',
  'Plant in late autumn, two metres apart.',
  '',
  '### Soil',
  '',
  'Loose, well-drained soil suits most fruit trees.',
  '',
  '## Harvest',
  '',
  'Pick when the fruit lifts away with a gentle twist.',
  '',
  '## Après-récolte',
  '',
  'Rake the leaves and mulch the young trees before the first frost.',
].join('\n');

const unsafe = [
  'Raw HTML stays text: <b onclick="window.unsafe = true">bold</b> <script>window.unsafe = true</script>',
  '',
  '[A script link](javascript:window.unsafe=true) and ![a data image](data:image/png;base64,AA)',
].join('\n');

const overrides = [
  '## Harvest by month',
  '',
  '```chart',
  'Apples 7',
  'Pears 4',
  'Plums 2',
  '```',
  '',
  '![A pear](pear.svg "Pear")',
].join('\n');

/** A chart drawn from a fenced block, an image source resolved, a heading given an anchor. */
function renderOverride(node: MarkdownNode, children: ReactNode): ReactNode {
  if (node.type === 'codeBlock' && node.language === 'chart') {
    const rows = node.text.split('\n').map((line) => line.split(' '));
    return (
      <figure data-lab-chart>
        <figcaption>Crates per month</figcaption>
        <ul>
          {rows.map(([label = '', value = '0']) => (
            <li key={label}>
              {label}: {'■'.repeat(Number(value))} {value}
            </li>
          ))}
        </ul>
      </figure>
    );
  }
  if (node.type === 'image') return <img src={pearDrawing} alt={node.alt} width={48} height={48} />;
  if (node.type === 'heading') {
    return (
      <h2 id={`override-${node.id}`}>
        {children} <a href={`#override-${node.id}`}>#</a>
      </h2>
    );
  }
  return undefined;
}

function OutlineDemo() {
  const document = useMemo(() => parseMarkdown(guide), []);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 24 }}>
      <Outline headings={listMarkdownHeadings(document, 'guide-')} aria-label="Guide outline" />
      <Markdown source={document} headingIdPrefix="guide-" data-lab-guide />
    </div>
  );
}

function RevisedListDemo() {
  const [revised, setRevised] = useState(false);
  return (
    <>
      <Button onPress={() => setRevised(!revised)}>
        {revised ? 'Restore paragraph' : 'Continue list'}
      </Button>
      <Markdown
        source={`- First stop\n\n${revised ? '- Second stop' : 'Summary'}\nMore details.`}
        isStreaming
      />
    </>
  );
}

function FindDemo() {
  const [query, setQuery] = useState('apple');
  return (
    <>
      <SearchField label="Find in notes" value={query} onChange={setQuery} />
      <TextMatchProvider query={query}>
        <Markdown source={`${samples.text}\n\n${samples.table}`} data-lab-find />
      </TextMatchProvider>
    </>
  );
}

const typedLines = 'Shopping list\nPears\nBread\n\nSignals ~{RESET}/~{READY} and ~~struck~~ text.';

mountLab(
  <>
    <LabSection
      title="Constructs"
      description="Each kind of block and inline at body size and at a small size: headings, emphasis, lists, code, a table, quotes, a break and links. A code block names its language only in data-language; the Streaming section highlights code through createCodeBlockOverride."
    >
      <StateMatrix
        axes={{ content: namesOf(samples), text: ['body', 'small'] }}
        render={({ content, text }) => (
          <div style={text === 'small' ? { fontSize: 12, maxWidth: 360 } : { maxWidth: 420 }}>
            <Markdown source={samples[content]} />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Written web addresses"
      description="With webLinks, addresses written as plain text become links of the same words, ending before punctuation; the authored link, the code and the address with a user stay as written. linkSchemes keeps the app: link, which stays in the page."
    >
      <Markdown
        data-lab-web-links
        webLinks
        linkSchemes={['app']}
        source={
          'Read www.example.com/guide, or the notes at https://example.org/notes (updated daily).\n\n' +
          'Authored: [the handbook](https://example.net/handbook). Code: `https://example.com`. ' +
          'With a user: https://user@example.com stays text. [Open settings](app:settings) keeps its scheme.'
        }
      />
    </LabSection>
    <LabSection
      title="Typed line breaks"
      description="With lineBreaks, every line break a person typed draws as one, as a chat that keeps people's lines does; without it, a single line break joins the lines. A single tilde before a brace, as in ~{RESET}/~{READY}, stays text instead of striking through."
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, maxWidth: 720 }}>
        <Markdown data-lab-line-breaks="off" source={typedLines} />
        <Markdown data-lab-line-breaks="on" lineBreaks source={typedLines} />
      </div>
    </LabSection>
    <LabSection
      title="Task lists"
      description="The crates link is plain label text in a read-only checkbox. The link in the later paragraph remains available."
    >
      <Markdown source={taskList} data-lab-tasks />
    </LabSection>
    <LabSection
      title="Nested blocks"
      description="Nested quotes can hold nested lists while keeping their content in source order. A line without the quote marker continues only an open paragraph: after a heading or a code block it starts a paragraph outside."
    >
      <Markdown
        source={`${'> '.repeat(6)}- outer\n${'> '.repeat(6)}  - nested item`}
        data-lab-nested
      />
      <Markdown source={lazyLines} data-lab-lazy />
    </LabSection>
    <LabSection
      title="Tabs in code"
      description="Code keeps its tabs as written, inside quotes and lists too, so copying a recipe gives back working tabs."
    >
      <Markdown source={tabbedCode} data-lab-tabs />
    </LabSection>
    <LabSection
      title="Heading ids and outline"
      description="One parse feeds the outline and the reader; headings carry prefixed ids and in-page links follow them."
    >
      <OutlineDemo />
    </LabSection>
    <LabSection
      title="Find"
      description="Text renders through TextMatch, so a TextMatchProvider marks the query in text, code and table cells."
    >
      <FindDemo />
    </LabSection>
    <LabSection
      title="Node overrides"
      description="renderNode draws a chart from a fenced block, resolves an image source and gives a heading an anchor."
    >
      <Markdown source={overrides} renderNode={renderOverride} data-lab-overrides />
    </LabSection>
    <LabSection
      title="Images as links"
      description="With images=link, an untrusted reply loads no image: each is a link to its source named by its text, and inside another link only its text."
    >
      <Markdown
        images="link"
        source={
          'A note with ![a pear](https://example.com/pear.png "Pear") and [a link with ![a fig](fig.png)](#figs).'
        }
        data-lab-image-links
      />
    </LabSection>
    <MarkdownOverrideSections />
    <LabSection
      title="Streaming"
      description="A long answer streams in chunk by chunk: incomplete emphasis, links, fences and table rows never flash raw markers, code renders through createCodeBlockOverride and [n] markers through createCitationOverride, and only the block a chunk changed renders again."
    >
      <StreamingDemo />
    </LabSection>
    <LabSection
      title="Streaming fenced code"
      description="These unfinished code samples contain a quoted fence. Both final lines stay literal."
    >
      <Markdown isStreaming source={'~~~md\n> ~~~\n123'} />
      <Markdown isStreaming source={'~~~md\n> ~~~\n**bold'} />
    </LabSection>
    <LabSection
      title="Revised stream"
      description="Replace a paragraph with the next item in the preceding list."
    >
      <RevisedListDemo />
    </LabSection>
    <LabSection
      title="Safe content"
      description="Raw HTML shows as text; a script link keeps its formatted label, and a data image keeps only its alt text."
    >
      <Markdown source={unsafe} data-lab-unsafe />
      <Markdown source={`[${'`code` '.repeat(8)}](javascript:noop)`} data-lab-unsafe-spans />
    </LabSection>
    <LabSection
      title="Large unbalanced input"
      description="Markers that never pair, nested brackets and unclosed link destinations parse in time proportional to their length."
    >
      <LargeInputDemo
        label="96 KB of unbalanced markers"
        build={() => 'a* _b '.repeat(8000) + '['.repeat(16_000) + '[a]('.repeat(8000)}
      >
        {(source) => <Markdown source={source} />}
      </LargeInputDemo>
    </LabSection>
    <MarkdownWideTableDemo />
    <LabSection
      title="Deep nesting"
      description="2,000 nested block quotes and 2,000 nested emphasis spans draw without overflowing the stack: past 256 levels elements are unwrapped and their text kept in order."
    >
      <LargeInputDemo
        name="deep-nesting"
        label="2,000 nested quotes and emphasis"
        build={() =>
          '>'.repeat(2000) + ' Deepest quote\n\n' + '*a '.repeat(2000) + 'b*'.repeat(2000)
        }
      >
        {(source) => <Markdown source={source} />}
      </LargeInputDemo>
    </LabSection>
  </>,
);
