# Time Zone Field

`TimeZoneField` chooses an IANA time zone, such as `Europe/Paris`, for a value that stores one: a [Select Field](SELECT-FIELD.md) whose options are the zones, each shown by its identifier with its offset from UTC at a reference instant and its generic name in the locale. It reads every zone through the platform's `Intl` data, so it ships no zone dataset.

## UIC-TIME-ZONE-FIELD-1 - Contract

### UIC-TIME-ZONE-FIELD-1.1 - Value

`TimeZoneField` shall be a single `SelectField` (UIC-SELECT-FIELD) on the field contract whose value is a zone identifier or `null`: `value`, `defaultValue`, `committedValue`, `onChange`, `onCommit` and `validate` read and write the identifier, Clear and Reset follow the field (UIC-FIELD-2), and `name` submits the identifier with a form (with `form`, UIC-FIELD-8.5). The root carries `ui-time-zone-field` alongside `ui-select-field`; every other select prop and hook applies, the filter shows from the start and the list is virtualized.

Implementation: `src/components/time-zone-field/time-zone-field.tsx`
Verification: `src/components/time-zone-field/time-zone-field.test.tsx`, `e2e/time-zone-field.spec.ts`

### UIC-TIME-ZONE-FIELD-1.2 - Zones, offsets and search

The options shall be `zones` (by default every zone the platform lists, with `UTC`), in order of their offset at the reference instant, west to east, then by identifier. Each option's label is the identifier with spaces for underscores; its description is the offset (`longOffset`, such as `GMT+05:45`) and the generic name (`longGeneric`, such as `Nepal Time`) in the locale. The reference instant is `referenceDate`, else now by the provider's clock; it is read to the quarter hour, so offsets follow daylight saving time and half- and quarter-hour zones at that instant, never a cached current offset. Before hydration (when the clock may not be read, UIC-PROVIDER-8.2) options show their names without offsets, so the server and the first client render agree. An invalid reference date also shows zone names without offsets. The filter matches the identifier, with spaces or as stored (`America/New_York`), the offset, as shown or in plain digits with a hyphen for a minus and with or without the leading zero (`+5:45`, `GMT+05:45`, `UTC-3:30`), whatever way the locale writes it, and the name in the locale; a zone the platform lists by an older identifier (`Asia/Calcutta`, `Europe/Kiev`) is also found by today's (`Asia/Kolkata`, `Kyiv`), while its label and stored value stay as listed. Until the list first opens, or the pointer first enters or focus first reaches its trigger, a closed field describes no zone: it offers only the zones its trigger may show (its `value`, `defaultValue` and `committedValue`, so a field that starts from a committed zone, or returns to it through Restore, shows it with spaces like any listed zone), by their identifiers. Its trigger is as wide as the longest offered zones from the first render, so the full list arriving changes nothing beside it. When the pointer enters or focus reaches the trigger, the field describes the offered zones 50 at a time, yielding to the page between slices so no single task makes the 800 or so formats a full list needs, then builds its list in a transition, ahead of the open (an open before the slices finish builds it at once, describing what is left), so the open itself costs what an ordinary select of that many options costs. The listed zones are described once for a reference instant and locale; a change of the chosen value describes no listed zone again, only a chosen zone outside the list. Describing a zone makes its two formats (generic name and offset; the offset in minutes is read from the offset text, or from a neutral `en-US` format when the locale writes other digits or writes offsets in a way that text is not read right, such as the minutes after a dot in Danish, Finnish, Indonesian, Sinhala and Slovenian or a minus as an en dash in Basque, which is checked once per locale), reads its strings and drops the formats: the strings of the last two locale and instant pairs are kept for every field, so describing again for one of them makes no format, and no format outlives the description that made it. Mounting a field describes nothing ahead of the pointer or focus.

Implementation: `src/components/time-zone-field/time-zones.ts`, `src/components/time-zone-field/zone-keywords.ts`, `src/components/time-zone-field/time-zone-field.tsx`
Verification: `src/components/time-zone-field/time-zone-field.test.tsx`, `e2e/time-zone-field.spec.ts`

### UIC-TIME-ZONE-FIELD-1.3 - Aliases and unknown zones

A zone in `zones` that the platform does not read shall be left out. A chosen zone outside `zones` that the platform reads, such as an alias (`US/Eastern`) or a renamed zone a platform lists by its older name (`Asia/Kolkata` for `Asia/Calcutta`), is kept as given and offered too; the field never replaces a value with another identifier or infers a zone from an offset. A value the platform does not read shows as itself and is invalid with the provider's `timeZoneUnknown` message (`typeMismatch`). Checking a value looks it up among the platform's listed zones; any other identifier is tried once, and the answer kept, so checking a value on each render makes no format.

Implementation: `src/components/time-zone-field/time-zone-field.tsx`, `src/components/time-zone-field/time-zones.ts`, `src/core/strings/field.ts`
Verification: `src/components/time-zone-field/time-zone-field.test.tsx`

## Hooks

| Hook                 | Kind | Values | Description                                            |
| -------------------- | ---- | ------ | ------------------------------------------------------ |
| `ui-time-zone-field` | root |        | The field's root, alongside `ui-select-field`'s hooks. |
