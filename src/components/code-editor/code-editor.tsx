'use client';

import type { FieldInputProps } from '../field/field.js';
import { CodeField } from './code-field.js';
import { CodeSearchPanel } from './code-search.js';
import { type CodeLanguageOptions, CodeSourceEditor } from './code-source-editor.js';
import type { CodeEditorSize, CodeEditorWrap, CodeSurfaceProps } from './code-surface.js';
import type { JsonSchema } from './json-schema.js';

export interface CodeEditorFieldProps
  extends
    Omit<FieldInputProps<string>, 'size'>,
    Omit<
      CodeSurfaceProps,
      keyof FieldInputProps<string> | 'ref' | 'wrap' | 'lineNumbers' | 'listDiagnostics'
    >,
    CodeLanguageOptions {
  /** A field with label, validation, dirty state, restore, undo and menu. Defaults to `field`. */
  variant?: 'field' | undefined;
  /** Whether long lines wrap. Defaults to `off` in the field, which scrolls them sideways. */
  wrap?: CodeEditorWrap | undefined;
  /** Numbers the source lines in a gutter. Defaults to `true` in the field. */
  lineNumbers?: boolean | undefined;
  /**
   * Lists the diagnostics below the source. Defaults to `false` in the field, whose message shows
   * the first error; marks and tips stay without it.
   */
  listDiagnostics?: boolean | undefined;
  /** Starting surface height. Defaults to md. */
  size?: CodeEditorSize | undefined;
  /** JSON Schema validation, completion and hover documentation in JSON mode. */
  schema?: JsonSchema | undefined;
}
export interface CodeEditorSurfaceProps extends CodeSurfaceProps, CodeLanguageOptions {
  /** A controlled editing surface for embedding inside other fields or widgets. */
  variant: 'surface';
}
export type CodeEditorProps = CodeEditorFieldProps | CodeEditorSurfaceProps;

function SurfaceEditor({ variant: _variant, ...surface }: CodeEditorSurfaceProps) {
  return <CodeSourceEditor {...surface} searchPanel={CodeSearchPanel} />;
}

/** A code field, or an embedded surface, with preset or custom syntax and located diagnostics. */
export function CodeEditor(props: CodeEditorProps) {
  return props.variant === 'surface' ? <SurfaceEditor {...props} /> : <CodeField {...props} />;
}

export type { CodeLanguage, CodeSyntax, CodeSyntaxRule } from './code-languages.js';
export type { CodeDiagnostic, CodeToken, CodeTokenizer } from './code-layers.js';
export { CodeSourceEditor } from './code-source-editor.js';
export type { CodeEditorResize, CodeEditorSize, CodeEditorWrap } from './code-surface.js';
export type { JsonSchema, JsonSchemaType } from './json-schema.js';
