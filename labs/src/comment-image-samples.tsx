import { createCommentImages } from '../../src/components/comment-composer/rich/index.js';

/** An SVG picture as an address the page can load without a server. */
const svg = (body: string, width: number, height: number) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`,
  )}`;

/** The images the lab's host already stores, by asset id. */
const stored = new Map<string, { url: string; alt: string }>([
  [
    'asset:flow',
    {
      alt: 'Flow diagram, page 4',
      url: svg(
        '<rect width="480" height="260" fill="#f8fafc"/>' +
          '<g fill="#e0e7ff" stroke="#4f46e5" stroke-width="2">' +
          '<rect x="24" y="100" width="110" height="60" rx="8"/>' +
          '<rect x="186" y="40" width="110" height="60" rx="8"/>' +
          '<rect x="186" y="160" width="110" height="60" rx="8"/>' +
          '<rect x="346" y="100" width="110" height="60" rx="8"/></g>' +
          '<g stroke="#334155" stroke-width="2" fill="none">' +
          '<path d="M134 130 L186 70"/><path d="M134 130 L186 190"/>' +
          '<path d="M296 70 L346 130"/><path d="M296 190 L346 130"/></g>' +
          '<g font-family="sans-serif" font-size="15" fill="#1e293b" text-anchor="middle">' +
          '<text x="79" y="135">Intake</text><text x="241" y="75">Filter</text>' +
          '<text x="241" y="195">Bypass</text><text x="401" y="135">Tank</text></g>',
        480,
        260,
      ),
    },
  ],
  [
    'asset:chart',
    {
      alt: 'Weekly harvest chart',
      url: svg(
        '<rect width="360" height="220" fill="#fffbeb"/>' +
          '<g fill="#d97706"><rect x="40" y="120" width="40" height="80"/>' +
          '<rect x="100" y="70" width="40" height="130"/><rect x="160" y="96" width="40" height="104"/>' +
          '<rect x="220" y="40" width="40" height="160"/><rect x="280" y="60" width="40" height="140"/></g>' +
          '<path d="M30 200 H340" stroke="#78350f" stroke-width="2"/>',
        360,
        220,
      ),
    },
  ],
  [
    'asset:landscape',
    {
      alt: 'Orchard at dusk',
      url: svg(
        '<rect width="320" height="200" fill="#c7d2fe"/><circle cx="240" cy="60" r="20" fill="#fde68a"/>' +
          '<path d="M0 140 L112 80 L192 130 L320 90 V200 H0 Z" fill="#3730a3"/>',
        320,
        200,
      ),
    },
  ],
  [
    'asset:icon',
    {
      alt: 'Valve symbol',
      url: svg(
        '<rect width="40" height="40" rx="6" fill="#ecfdf5"/>' +
          '<path d="M6 10 L20 20 L6 30 Z M34 10 L20 20 L34 30 Z" fill="#047857"/>',
        40,
        40,
      ),
    },
  ],
  // An address that answers with no picture.
  ['asset:damaged', { alt: 'Damaged scan', url: 'data:image/png;base64,AAAA' }],
]);

let uploaded = 0;

/**
 * The lab's host: it keeps uploads as the page's own file addresses, taking about a second and a
 * half with progress, and fails a file whose name holds "fail"; `choose` offers the stored images.
 */
export const sampleImages = createCommentImages({
  upload: (file, { signal, onProgress }) =>
    new Promise((resolve, reject) => {
      let step = 0;
      const timer = window.setInterval(() => {
        step += 1;
        onProgress(step / 6);
        if (step < 6) return;
        window.clearInterval(timer);
        if (file.name.includes('fail')) {
          reject(new Error('The storage refused the file.'));
          return;
        }
        uploaded += 1;
        const source = `asset:upload-${uploaded}`;
        stored.set(source, { url: URL.createObjectURL(file), alt: '' });
        resolve({ source });
      }, 250);
      signal.addEventListener('abort', () => {
        window.clearInterval(timer);
        reject(new Error('aborted'));
      });
    }),
  resolve: (source) => stored.get(source)?.url,
  choose: () =>
    Promise.resolve([
      { source: 'asset:flow', alt: 'Flow diagram, page 4' },
      { source: 'asset:chart', alt: 'Weekly harvest chart' },
    ]),
  maxBytes: 5 * 1024 * 1024,
});

/** The same host without a picker: the add image button opens the file chooser directly. */
export const sampleUploadOnly = createCommentImages({
  upload: sampleImages.upload,
  resolve: sampleImages.resolve,
});

/** A comment an agent might write: a screenshot alone, a row, and a symbol inside a sentence. */
export const agentComment = [
  'I took this from the spec, page 4:',
  '![Flow diagram, page 4|full](asset:flow)',
  'Compare the harvest and the orchard:',
  '![Weekly harvest chart](asset:chart) ![Orchard at dusk](asset:landscape)',
  'The bypass uses the ![Valve symbol](asset:icon) valve, see the small copy: ![Flow diagram, page 4|small](asset:flow)',
].join('\n');
