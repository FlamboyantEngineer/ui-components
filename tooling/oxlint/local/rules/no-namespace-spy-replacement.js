// Rejects `vi.spyOn(namespace, 'name')` on a module namespace import when the spy then replaces the
// export (`mockReturnValue`, `mockImplementation` and the other `mock…` setters): that swaps a
// module's export for a canned one exactly as `vi.mock` does, which `anti-slop/no-module-mocking`
// rejects (specs/TOOLING.md, UIC-TOOLING-3.3). A spy that only watches the real export stays allowed.

import { defineRule } from '@oxlint/plugins';

/** Spy methods that change what the spied function does; the rest only read or reset its record. */
const REPLACING = /^mock(?:Implementation|ReturnValue|ResolvedValue|RejectedValue)(?:Once)?$/;

/** Resolves an identifier to its binding by walking lexical scopes upward. */
function resolveVariable(sourceCode, identifier) {
  let scope = sourceCode.getScope(identifier);
  while (scope !== null) {
    const variable = scope.set.get(identifier.name);
    if (variable !== undefined) return variable;
    scope = scope.upper;
  }
  return null;
}

/** Whether `node` is the namespace of an `import * as name from '…'`. */
function isNamespaceImport(sourceCode, node) {
  if (node.type !== 'Identifier') return false;
  const variable = resolveVariable(sourceCode, node);
  return (
    variable !== null &&
    variable.defs.some(
      (definition) =>
        definition.type === 'ImportBinding' && definition.node.type === 'ImportNamespaceSpecifier',
    )
  );
}

/** Whether `node` is `vi.spyOn(…)` (or `jest.spyOn(…)`). */
function isSpyOn(node) {
  const callee = node.callee;
  return (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object.type === 'Identifier' &&
    (callee.object.name === 'vi' || callee.object.name === 'jest') &&
    callee.property.type === 'Identifier' &&
    callee.property.name === 'spyOn'
  );
}

/** Whether `node` is the object of a call to a replacing `mock…` method. */
function replacesThrough(node) {
  const member = node.parent;
  return (
    member?.type === 'MemberExpression' &&
    member.object === node &&
    !member.computed &&
    member.property.type === 'Identifier' &&
    REPLACING.test(member.property.name) &&
    member.parent?.type === 'CallExpression' &&
    member.parent.callee === member
  );
}

/** Whether the spy created by `call` is replaced, chained or through the variable it is stored in. */
function isReplaced(sourceCode, call) {
  let node = call;
  // A chain of replacing calls returns the spy again: `spyOn(…).mockReturnValue(…)`.
  if (replacesThrough(node)) return true;
  while (node.parent?.type === 'AwaitExpression' || node.parent?.type === 'TSAsExpression') {
    node = node.parent;
  }
  const declarator = node.parent;
  if (declarator?.type !== 'VariableDeclarator' || declarator.id.type !== 'Identifier')
    return false;
  const variable = resolveVariable(sourceCode, declarator.id);
  return (variable?.references ?? []).some((reference) => replacesThrough(reference.identifier));
}

export const noNamespaceSpyReplacementRule = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow replacing a module export through a spy on its namespace import; that is module mocking.',
    },
    messages: {
      replaced:
        'This spy replaces an export of a module namespace, which is module mocking. Drive the real export through its inputs, or pass the dependency through a real seam.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (!isSpyOn(node)) return;
        const [target] = node.arguments;
        if (target === undefined || !isNamespaceImport(context.sourceCode, target)) return;
        if (isReplaced(context.sourceCode, node)) context.report({ node, messageId: 'replaced' });
      },
    };
  },
});
