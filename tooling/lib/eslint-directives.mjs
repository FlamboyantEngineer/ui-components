// An ESLint plugin for the shared configuration (specs/TOOLING.md, UIC-TOOLING-3.1): every comment
// that turns a rule off says why after `--`, as the Oxlint ones do, so review reads a reason instead
// of guessing one.

/** `eslint-disable`, `eslint-disable-line` and `eslint-disable-next-line` at a comment's start. */
const DISABLE = /^\s*eslint-disable(?:-next-line|-line)?(?:\s|$)/;

/** @type {import('eslint').Rule.RuleModule} */
const requireReason = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Require a reason after `--` on every comment that disables a rule.' },
    messages: {
      missing: 'Say why the rule does not fit here: `eslint-disable… <rule> -- <reason>`.',
      unnamed:
        'Line {{line}}: name the rules this comment disables; a comment never turns every rule off.',
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!DISABLE.test(comment.value)) continue;
          const [directive = '', reason] = comment.value.split(/\s--\s/, 2);
          const rules = directive
            .trim()
            .replace(/^eslint-disable(?:-next-line|-line)?/, '')
            .trim();
          const loc = comment.loc ?? { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } };
          // A comment that disables every rule would hide its own report, so that one is reported
          // at the file's start, which it cannot cover.
          if (rules === '')
            context.report({
              loc: { line: 1, column: 0 },
              messageId: 'unnamed',
              data: { line: String(loc.start.line) },
            });
          else if (reason === undefined || reason.trim() === '')
            context.report({ loc, messageId: 'missing' });
        }
      },
    };
  },
};

export default { meta: { name: 'directives' }, rules: { 'require-reason': requireReason } };
