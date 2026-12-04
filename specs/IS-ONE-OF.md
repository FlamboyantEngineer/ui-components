# Is One Of

`isOneOf` narrows a value a control or a parser reports, such as a string, to one of a known list of options, so library code reads it without asserting its type.

## UIC-IS-ONE-OF-1 - Membership

### UIC-IS-ONE-OF-1.1 - Option or not

`isOneOf(options, value)` shall return `true` when `value` is equal to one of `options` and `false` for any other value, including values of another type.

Implementation: `src/utils/is-one-of.ts`
Verification: `src/utils/is-one-of.test.ts`
