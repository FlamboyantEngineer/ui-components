'use client';

import {
  type ReactNode,
  type Ref,
  type RefCallback,
  type RefObject,
  useEffect,
  useId,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { FocusEventProps, KeyboardEventProps } from '../../core/events.js';
import { CloseGlyph, SearchGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, ControlSize, RefProps } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { contentStrings, fieldStrings } from '../../core/strings/index.js';
import {
  ButtonContext,
  Group,
  Input,
  Label,
  SearchField as AriaSearchField,
  Text,
} from '../../primitives/index.js';
import { toBubblingKeyHandlers } from '../../utils/bubbling-keys.js';
import { leaveComposingSearchKeys } from '../../utils/is-composing-key.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useNativeReset } from '../../utils/use-native-reset.js';
import { Button, ButtonSpinner } from '../button/button.js';
import {
  type FieldIssues,
  type FieldLabelLayout,
  FieldMessage,
  type FieldTextInputProps,
  type FieldValidation,
  type FieldValidationBehavior,
  resolveFieldValidation,
  toIssueList,
  toSpellCheckAttribute,
  useScopedLock,
} from '../field/field.js';

/** Where a search box's label sits: on the input only, or drawn above the box. */
export type SearchFieldLabelLayout = Extract<FieldLabelLayout, 'label-control' | 'control-only'>;

export interface SearchFieldProps
  extends
    RefProps<HTMLDivElement>,
    BaseProps,
    FieldTextInputProps,
    FocusEventProps,
    KeyboardEventProps {
  /** The accessible name of the search box, and its visible label in the `label-control` layout. */
  label: string;
  /** The query, controlled. */
  value?: string | undefined;
  /** The query the box starts with, uncontrolled. */
  defaultValue?: string | undefined;
  /** Called with the query on each change. */
  onChange?: ((value: string) => void) | undefined;
  /** Called with the query when Enter is pressed. */
  onSubmit?: ((value: string) => void) | undefined;
  /** Called after Escape or the clear button empties the query. */
  onClear?: (() => void) | undefined;
  /** The form name the query submits under. */
  name?: string | undefined;
  /** The id of the native form the query belongs to, wherever the field sits. */
  form?: string | undefined;
  isDisabled?: boolean | undefined;
  isReadOnly?: boolean | undefined;
  /**
   * Checks the query, as a field's `validate` does: an `error` issue makes it invalid, a `warning`
   * only advises. The first message shows below the box in the `label-control` layout.
   */
  validate?: ((value: string) => FieldIssues) | undefined;
  /** `native` also reports an error to the browser's constraint validation. Defaults to `aria`. */
  validationBehavior?: FieldValidationBehavior | undefined;
  /** Names the clear button. Defaults to the provider's `clearSearch`. */
  clearLabel?: string | undefined;
  /** Visible text for the clear button, which otherwise shows the `close` glyph. */
  clearText?: string | undefined;
  /** Box size. Defaults to `md`. */
  size?: ControlSize | undefined;
  /**
   * `control-only` (the default) names the input with the label; `label-control` draws the label
   * above the box, and the description and error message below it.
   */
  labelLayout?: SearchFieldLabelLayout | undefined;
  /** In the `label-control` layout, help text below the box, which describes the input. */
  description?: ReactNode;
  /** Results are loading: a spinner shows after the input. */
  isPending?: boolean | undefined;
  /** Receives the input, so a caller can move focus to it: a ref object or a callback ref. */
  inputRef?: Ref<HTMLInputElement> | undefined;
}

interface SearchBoxProps {
  /** Puts the input in the field's own ref and the caller's. */
  inputRef: RefCallback<HTMLInputElement>;
  placeholder: string | undefined;
  isPending: boolean;
  /** Clears the query, or `null` while the box shows no clear button. */
  onClear: (() => void) | null;
  clearLabel: string;
  clearText: string | undefined;
}

const hooks = createHooks(
  'search-field',
  ['label', 'group', 'glyph', 'input', 'spinner', 'clear', 'description', 'message'],
  { group: 'input-group', glyph: 'input-group-addon', input: 'input-group-control' },
);

/**
 * The clear button. React Aria's own clear button is left out of the tab order and moves focus as a
 * press starts, which a keyboard press cannot survive, so this one stays outside its context.
 */
function ClearButton({
  label,
  text,
  onPress,
}: {
  label: string;
  text?: string;
  onPress: () => void;
}) {
  const shared = { className: hooks.slotClass('clear'), size: 'xs' as const, onPress };
  return (
    <ButtonContext value={null}>
      {text ? (
        <Button {...shared} variant="ghost" aria-label={label}>
          {text}
        </Button>
      ) : (
        <Button {...shared} icon={CloseGlyph} label={label} />
      )}
    </ButtonContext>
  );
}

/** The parts inside the box's frame: the glyph, the input, the spinner and the clear button. */
function SearchBox({
  inputRef,
  placeholder,
  isPending,
  onClear,
  clearLabel,
  clearText,
}: SearchBoxProps) {
  return (
    <>
      <Glyph icon={SearchGlyph} {...hooks.slot('glyph')} />
      <Input
        {...hooks.slot('input')}
        ref={inputRef}
        placeholder={placeholder}
        onKeyDownCapture={leaveComposingSearchKeys}
      />
      {isPending ? <ButtonSpinner className={hooks.slotClass('spinner')} /> : null}
      {onClear ? <ClearButton label={clearLabel} text={clearText} onPress={onClear} /> : null}
    </>
  );
}

/**
 * The query, controlled by the caller or held here, so `validate` can check it as it changes. A
 * native form reset puts back the query the field mounted with, once every listener has seen it,
 * and never when one cancelled it.
 */
function useQuery(
  { value, defaultValue, onChange }: Pick<SearchFieldProps, 'value' | 'defaultValue' | 'onChange'>,
  input: RefObject<HTMLInputElement | null>,
) {
  const [query, change] = useControllableState(value, defaultValue ?? '', onChange);
  const [initial] = useState(query);
  const isResetting = useNativeReset(input, () => {
    if (query !== initial) change(initial);
  });
  return {
    query,
    change: (next: string) => {
      if (!isResetting()) change(next);
    },
  };
}

/**
 * The query's validation from `validate`, and in the `native` behavior its error as the input's
 * custom validity, so a form submit is refused while the query is invalid.
 */
function useQueryValidation(
  query: string,
  {
    validate,
    validationBehavior = 'aria',
    input,
  }: {
    validate: SearchFieldProps['validate'];
    validationBehavior: FieldValidationBehavior | undefined;
    input: RefObject<HTMLInputElement | null>;
  },
): FieldValidation {
  const strings = useText(contentStrings, fieldStrings);
  const { validation } = resolveFieldValidation(toIssueList(validate?.(query)), false, strings);
  const validity =
    validationBehavior === 'native' && validation.status === 'invalid'
      ? (validation.message ?? '')
      : '';
  useEffect(() => {
    const element = input.current;
    element?.setCustomValidity(validity);
    return () => element?.setCustomValidity('');
  }, [input, validity]);
  return validation;
}

/**
 * Whether the field has a description, which React Aria re-reads to find the description's id when
 * it changes: a description that arrives with a label layout change then still describes the input.
 * The building block takes it at runtime though its types leave it out.
 */
function toDescriptionSlot(description: ReactNode) {
  return { description: isEmptyNode(description) ? undefined : true };
}

/**
 * The box in its group, with the label above it and the description and message below it in the
 * `label-control` layout. One structure in both layouts, so a layout change keeps the input, its
 * text and its focus.
 */
function SearchParts({
  hasLabel,
  label,
  box,
  description,
  messageId,
  validation,
}: {
  hasLabel: boolean;
  label: string;
  box: ReactNode;
  description: ReactNode;
  messageId: string;
  validation: FieldValidation;
}) {
  return (
    <>
      {hasLabel ? <Label {...hooks.slot('label')}>{label}</Label> : null}
      <Group {...hooks.slot('group')} role="presentation">
        {box}
      </Group>
      {hasLabel && !isEmptyNode(description) ? (
        <Text {...hooks.slot('description')} slot="description">
          {description}
        </Text>
      ) : null}
      {hasLabel ? (
        <FieldMessage id={messageId} validation={validation} hooks={hooks}>
          {validation.message}
        </FieldMessage>
      ) : null}
    </>
  );
}

/**
 * A search or filter box: a search glyph, the query input, a spinner while results load and a clear
 * button while it holds text. Escape clears the query and Enter submits it. `validate` checks the
 * query as a field does. In the `label-control` layout it also draws its label, description and
 * validation message around the box.
 */
export function SearchField({
  label,
  placeholder,
  clearLabel,
  clearText,
  size = 'md',
  labelLayout = 'control-only',
  description,
  isPending = false,
  inputRef,
  className,
  onClear,
  spellCheck,
  value,
  defaultValue,
  onChange,
  validate,
  validationBehavior,
  ...rest
}: SearchFieldProps) {
  const strings = useText(contentStrings, fieldStrings);
  const [input, setInput] = useForwardedRef(inputRef);
  const messageId = useId();
  const { query, change } = useQuery({ value, defaultValue, onChange }, input);
  const validation = useQueryValidation(query, { validate, validationBehavior, input });
  const isInvalid = validation.status === 'invalid';
  const hasLabel = labelLayout === 'label-control';
  const hasMessage = hasLabel && validation.message !== undefined;
  const data = { size, labelLayout, pending: isPending, validation: validation.status };
  const { isDisabled, isReadOnly } = useScopedLock(rest);
  const clear = () => {
    input.current?.focus();
    change('');
    onClear?.();
  };
  return (
    <AriaSearchField
      {...rest}
      {...toBubblingKeyHandlers(rest)}
      isDisabled={isDisabled}
      isReadOnly={isReadOnly}
      {...hooks.root({ className, props: rest, data })}
      aria-label={hasLabel ? undefined : label}
      aria-describedby={hasMessage ? messageId : undefined}
      spellCheck={toSpellCheckAttribute(spellCheck)}
      value={query}
      onChange={change}
      isInvalid={isInvalid}
      validationBehavior="aria"
      onClear={onClear}
      {...toDescriptionSlot(hasLabel ? description : undefined)}
    >
      {({ isEmpty, isDisabled, isReadOnly }) => {
        const box = (
          <SearchBox
            inputRef={setInput}
            placeholder={placeholder}
            isPending={isPending}
            onClear={isEmpty || isDisabled || isReadOnly ? null : clear}
            clearLabel={clearLabel ?? strings.clearSearch}
            clearText={clearText}
          />
        );
        return (
          <SearchParts
            hasLabel={hasLabel}
            label={label}
            box={box}
            description={description}
            messageId={messageId}
            validation={validation}
          />
        );
      }}
    </AriaSearchField>
  );
}

const keepForm = () => {};

/**
 * A search box that narrows what a component shows. Its text changes only the view, so a read-only
 * scope around it leaves it usable, and it is no value of a form around it, so Enter never submits
 * that form.
 */
export function FilterSearchField(props: Omit<SearchFieldProps, 'isReadOnly' | 'onSubmit'>) {
  return <SearchField {...props} isReadOnly={false} onSubmit={keepForm} />;
}
