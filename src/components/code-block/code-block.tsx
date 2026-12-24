'use client';

import { type ReactNode, useId, useMemo } from 'react';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { codeStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import type { CodeEditorWrap, CodeTokenizer } from '../code-editor/code-editor.js';
import {
  codeBlockHooks as hooks,
  CodeTokens,
  countLines,
  countNumberedLines,
  type NumberedLines,
  readCodeBlockValue,
  readFirstLineNumber,
  splitTerminalLines,
  type TerminalLine,
  TerminalLines,
} from './code-block-content.js';
import { findLanguageTokenizer } from './code-block-languages.js';
import {
  CodeBlockActions,
  CodeBlockCopyButton,
  CodeBlockFrame,
  type CodeBlockFrameProps,
  CodeBlockHeader,
  CodePane,
} from './code-block-parts.js';

export type {
  CodeBlockActionsProps,
  CodeBlockContentProps,
  CodeBlockCopyButtonProps,
  CodeBlockFooterProps,
  CodeBlockFrameProps,
  CodeBlockHeaderProps,
  CodeBlockLineProps,
  CodeBlockLineVariant,
  CodeBlockTitleProps,
} from './code-block-parts.js';
export {
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockFooter,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from './code-block-parts.js';
export type { CodeBlockOverrideOptions } from './markdown-code-block.js';
export { createCodeBlockOverride } from './markdown-code-block.js';

/** `code` shows source; `terminal` shows commands after a prompt and their output. */
export type CodeBlockVariant = 'code' | 'terminal';

/** `sm` tightens the block's padding and type, shadcn/ui's small code block. */
export type CodeBlockSize = 'default' | 'sm';

/** The data of a code block, as a message part carries it. */
export interface CodeBlockData {
  /** The code, shown exactly as given. */
  code: string;
  /** The language, such as `ts`; heads the block when there is no `title`. */
  language?: string | undefined;
  /** Heads the block in place of the language, such as a file name. */
  title?: string | undefined;
  /** Defaults to `code`. */
  variant?: CodeBlockVariant | undefined;
}

export interface CodeBlockDataProps extends RefProps<HTMLDivElement>, BaseProps, CodeBlockData {
  /** Padding and type size. Defaults to `default`. */
  size?: CodeBlockSize | undefined;
  /** Shows an Apply action that hands over the block's value, such as to insert it in a file. */
  onApply?: ((code: string) => void) | undefined;
  /** Names the Apply action. Defaults to the provider's `codeBlockApply` string. */
  applyLabel?: string | undefined;
  /**
   * Splits the code of a `code` block into typed tokens for highlighting, as `CodeEditor` does.
   * Defaults to the built-in highlighting of `language`, such as `ts`, `py` or `json`.
   */
  tokenize?: CodeTokenizer | undefined;
  /** The prompt that starts a command line of a `terminal` block. Defaults to `$`. */
  prompt?: string | undefined;
  /** Numbers the lines, from 1; the numbers stay out of the text, a selection and Copy. */
  lineNumbers?: boolean | undefined;
  /** The number of the first line with `lineNumbers`, such as a snippet's line in its file. Defaults to 1. */
  firstLineNumber?: number | undefined;
  /** `off` (the default) scrolls long lines sideways; `soft` wraps them. */
  wrap?: CodeEditorWrap | undefined;
}

/** A block drawn from its `code`, or with `children` and no `code`, one composed from parts. */
export type CodeBlockProps = CodeBlockDataProps | CodeBlockFrameProps;

function isDataBlock(props: CodeBlockProps): props is CodeBlockDataProps {
  return props.code !== undefined;
}

function readCopyLabel(
  strings: TextOfModules<[typeof codeStrings]>,
  variant: CodeBlockVariant,
  commands: TerminalLine[],
) {
  if (variant === 'code') return strings.codeBlockCopy;
  // A continuation line belongs to the command above it.
  const count = commands.filter((line) => !line.isContinuation).length;
  return count > 0 ? strings.codeBlockCopyCommands(count) : strings.codeBlockCopyOutput;
}

/** The lines numbered with `lineNumbers`, from the first line's number (a whole number from 1). */
function readNumberedLines(code: string, firstLineNumber: number | undefined): NumberedLines {
  return {
    count: countNumberedLines(countLines(code), code),
    first: readFirstLineNumber(firstLineNumber),
  };
}

/**
 * A block of code headed by its title or language, with a Copy button and an optional Apply
 * action. The code is preformatted and scrolls, or wraps on request; while it overflows, the reader
 * can focus it to scroll by keyboard. A `terminal` block marks its command lines and copies only the
 * commands.
 */
export function CodeBlock(props: CodeBlockProps) {
  return isDataBlock(props) ? <DataCodeBlock {...props} /> : <CodeBlockFrame {...props} />;
}

/** The data block's header: its title, then its Apply and Copy actions. */
function DataCodeBlockHeader(props: {
  titleId: string;
  title: ReactNode;
  onApply: ((code: string) => void) | undefined;
  applyLabel: string | undefined;
  value: string;
  copyLabel: string;
}) {
  const { onApply, value } = props;
  const strings = useText(codeStrings);
  return (
    <CodeBlockHeader>
      <span {...hooks.slot('title')} id={props.titleId}>
        {props.title}
      </span>
      <CodeBlockActions>
        {onApply ? (
          <Button
            className={hooks.slotClass('apply')}
            size="sm"
            variant="ghost"
            onPress={() => onApply(value)}
          >
            {props.applyLabel ?? strings.codeBlockApply}
          </Button>
        ) : null}
        <CodeBlockCopyButton value={value} label={props.copyLabel} />
      </CodeBlockActions>
    </CodeBlockHeader>
  );
}

function DataCodeBlock({
  ref,
  code,
  language,
  title,
  variant = 'code',
  size = 'default',
  onApply,
  applyLabel,
  tokenize,
  prompt = '$',
  lineNumbers = false,
  firstLineNumber,
  wrap = 'off',
  className,
  id,
  ...rest
}: CodeBlockDataProps) {
  const strings = useText(codeStrings);
  const titleId = useId();
  const lines = useMemo(
    () => (variant === 'terminal' ? splitTerminalLines(code, prompt) : null),
    [code, prompt, variant],
  );
  const commands = lines?.filter((line) => line.kind === 'command') ?? [];
  const value = readCodeBlockValue(code, commands);
  const numbered = lineNumbers ? readNumberedLines(code, firstLineNumber) : null;
  return (
    <div
      ref={ref}
      {...hooks.root({ className, props: rest, data: { variant, size, language } })}
      id={id}
      role="group"
      aria-labelledby={titleId}
    >
      <DataCodeBlockHeader
        titleId={titleId}
        title={title ?? language ?? strings.codeBlockTitle(variant)}
        onApply={onApply}
        applyLabel={applyLabel}
        value={value}
        copyLabel={readCopyLabel(strings, variant, commands)}
      />
      <CodePane wrap={wrap} numbered={numbered}>
        {lines ? (
          <TerminalLines lines={lines} prompt={prompt} numbered={numbered} />
        ) : (
          <CodeTokens
            code={code}
            tokenize={tokenize ?? findLanguageTokenizer(language)}
            numbered={numbered}
          />
        )}
      </CodePane>
    </div>
  );
}
