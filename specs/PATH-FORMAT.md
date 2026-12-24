# Path Format

A pure display helper formats location text. It renders no control and fetches nothing.

## UIC-PATH-FORMAT-1 - Display text

### UIC-PATH-FORMAT-1.1 - Labels and separator

`PATH_SEPARATOR` shall be `/`. `formatPath` shall trim labels, omit blank labels and join the remaining labels with one separator. A string input is split on `/`; array entries remain whole, including embedded slashes. Input arrays are unchanged and text is returned literally without interpreting markup.

Implementation: `src/utils/path.ts`
Verification: `src/utils/path.test.ts`

### UIC-PATH-FORMAT-1.2 - Root and empty values

With `rooted`, a nonempty formatted path shall begin with `/`. A path without labels, including null or undefined, shall return `emptyLabel` when supplied, otherwise `/` when rooted and an empty string when not rooted.

Implementation: `src/utils/path.ts`
Verification: `src/utils/path.test.ts`

### UIC-PATH-FORMAT-1.3 - Folder ancestry

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-PATH-FORMAT-1.4 - Resolved paths and fallback text

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`
