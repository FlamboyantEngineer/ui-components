'use client';

import { useDeferredValue, useMemo } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings, fieldStrings, tableStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { Button } from '../button/button.js';
import {
  Field,
  type FieldControlProps,
  type FieldIssue,
  toAriaControlProps,
  useFieldControl,
} from '../field/field.js';
import { normalizeCodeSource } from './code-editing.js';
import type { CodeEditorFieldProps } from './code-editor.js';
import { codeEditorHooks as hooks } from './code-editor-hooks.js';
import { resolveCodeTokenizer } from './code-languages.js';
import { CodeSurface, type CodeSurfaceProps } from './code-surface.js';
import { createJsonChecker } from './json-check.js';
import { createJsonCompletion, describeJsonAt } from './json-complete.js';
import { formatJson } from './json-text.js';

/** The field's control props the surface takes: all of them but the validation behaviour. */
function toSurfaceControlProps(control: FieldControlProps) {
  const { validationBehavior: _behavior, ...props } = toAriaControlProps(control);
  return props;
}

interface CodeFormatProps {
  isFieldDisabled: boolean;
  isFormattable: boolean;
  onPress: () => void;
}

/**
 * A code field with optional JSON parsing and schema validation. JSON follows `schema` when
 * given, with problems marked where they are, completions and hover documentation from the schema,
 * and a Format button that rewrites valid text with standard indentation. It commits when focus
 * leaves the field and when the text is formatted. Blank text is valid unless the field is required.
 */
function CodeFormat({ isFieldDisabled, isFormattable, onPress }: CodeFormatProps) {
  const strings = useText(contentStrings, fieldStrings, tableStrings);
  return (
    <Button
      className={hooks.slotClass('format')}
      size="xs"
      variant="ghost"
      isDisabled={isFieldDisabled || !isFormattable}
      // Formatting makes the text formatted, which disables the button: it keeps focus.
      focusableWhenDisabled={!isFieldDisabled}
      onPress={onPress}
    >
      {strings.format}
    </Button>
  );
}

/**
 * The field's check: a JSON field's own parse and schema problem, numbering lines as the gutter
 * does like the caller's diagnostics, else the caller's first error.
 */
function useCodeFieldCheck(props: CodeEditorFieldProps) {
  const strings = useText(contentStrings, fieldStrings, tableStrings);
  const { schema, language = 'text', firstLineNumber } = props;
  const isJson = language === 'json';
  const problem = props.diagnostics?.find(
    (problem) => !problem.severity || problem.severity === 'error',
  );
  const check = useMemo(
    () => createJsonChecker({ schema, strings, firstLine: firstLineNumber }),
    [schema, strings, firstLineNumber],
  );
  return {
    check,
    isJson,
    checkField: (value: string): FieldIssue | null =>
      (isJson ? check(normalizeCodeSource(value)).issue : null) ??
      (problem ? { severity: 'error', message: problem.message } : null),
  };
}

/** Formats the JSON text and commits it, when formatting changes it. */
function formatCode(
  state: { value: string; setValue: (value: string) => void; commit: () => void },
  indent: number,
) {
  const next = formatJson(state.value, indent);
  if (next === null || next === state.value) return;
  state.setValue(next);
  state.commit();
}

function useCodeField({ size = 'md', variant: _variant, ...props }: CodeEditorFieldProps) {
  const { schema, language = 'text' } = props;
  const { check, isJson, checkField } = useCodeFieldCheck(props);
  const { state, field, rest } = useFieldControl<string, CodeEditorFieldProps>(props, {
    initialValue: '',
    emptyValue: '',
    check: checkField,
  });
  const value = useMemo(() => normalizeCodeSource(state.value), [state.value]);
  const {
    indent = 2,
    lineNumbers = true,
    placeholder,
    autoCloseBrackets,
    language: _language,
    syntax,
    schema: _schema,
    tokenize,
    diagnostics: suppliedDiagnostics,
    completions: suppliedCompletions,
    renderHover: suppliedHover,
    toolbar: suppliedToolbar,
    ...options
  } = rest;
  // Formatting a large text is slow and only enables the button, so typing never waits for it.
  const shownValue = useDeferredValue(state.value);
  const formatted = useMemo(
    () => (isJson ? formatJson(shownValue, indent) : null),
    [isJson, shownValue, indent],
  );
  const isFormattable = formatted !== null && formatted !== shownValue;
  // The checker keeps its last result, so the list changes only when the value's problems or the
  // supplied ones do, and the surface keeps its marks.
  const ownDiagnostics = isJson ? check(value).diagnostics : undefined;
  const diagnostics = useMemo(
    () => [...(ownDiagnostics ?? []), ...(suppliedDiagnostics ?? [])],
    [ownDiagnostics, suppliedDiagnostics],
  );
  const tokenizer = useMemo(
    () => tokenize ?? resolveCodeTokenizer({ language, syntax }),
    [tokenize, language, syntax],
  );
  const completions = useMemo(() => (schema ? createJsonCompletion(schema) : undefined), [schema]);
  // A disabled editor keeps the button, disabled, so disabling never changes the editor's size.
  const hasFormat = isJson && !state.isReadOnly;
  // One shape whatever the language and read-only state, so the host's toolbar keeps its elements.
  const toolbar =
    isEmptyNode(suppliedToolbar) && !hasFormat ? null : (
      <>
        {suppliedToolbar}
        {hasFormat ? (
          <CodeFormat
            isFieldDisabled={state.isDisabled}
            isFormattable={isFormattable}
            onPress={() => formatCode(state, indent)}
          />
        ) : null}
      </>
    );
  return {
    state,
    value,
    field,
    size,
    language,
    schema,
    isJson,
    options,
    tokenizer,
    diagnostics,
    suppliedCompletions,
    completions,
    suppliedHover,
    indent,
    autoCloseBrackets,
    lineNumbers,
    placeholder,
    toolbar,
    wrap: props.wrap ?? 'off',
  };
}
export function CodeField(props: CodeEditorFieldProps) {
  const code = useCodeField(props);
  const { state, value, field, size, language, isJson, schema } = code;
  return (
    <Field
      state={state}
      {...field}
      size={size}
      {...hooks.root({
        className: field.className,
        data: { variant: 'field', language, invalid: state.validation.status === 'invalid' },
      })}
      commitOnBlur
    >
      {(control) => (
        <CodeSurface
          {...(code.options as Partial<CodeSurfaceProps>)}
          language={language}
          {...toSurfaceControlProps(control)}
          ref={control.ref}
          value={value}
          // oxlint-disable-next-line typescript/unbound-method -- FieldState's members are closures from useFieldState, so they need no `this`.
          onChange={state.setValue}
          tokenize={code.tokenizer}
          diagnostics={code.diagnostics}
          listDiagnostics={props.listDiagnostics ?? false}
          completions={code.suppliedCompletions ?? (isJson ? code.completions : undefined)}
          renderHover={
            code.suppliedHover ??
            (isJson && schema ? (offset) => describeJsonAt(schema, value, offset) : undefined)
          }
          indent={code.indent}
          autoCloseBrackets={code.autoCloseBrackets}
          size={size}
          wrap={code.wrap}
          lineNumbers={code.lineNumbers}
          placeholder={code.placeholder}
          toolbar={code.toolbar}
        />
      )}
    </Field>
  );
}
