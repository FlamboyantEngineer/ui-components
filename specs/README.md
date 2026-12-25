# Specs

Each file in this directory specifies one component, one family of components, or one shared contract. Specs are the source of truth for behaviour and for styling hooks; tests and labs verify them.

## Ownership

| Document                             | Owns                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------- |
| [HOOK-CONTRACT.md](HOOK-CONTRACT.md) | The rules every hook follows: class and attribute naming, inline styles, caller hooks. |
| [PROVIDER.md](PROVIDER.md)           | `UiProvider`: glyphs, strings, locale, links and storage.                              |
| [COMPOSITION.md](COMPOSITION.md)     | Swapping elements with `render`, merging props, slot props and controlled state.       |
| [COLLECTIONS.md](COLLECTIONS.md)     | Virtualized and incrementally loaded collections.                                      |
| [PRIMITIVES.md](PRIMITIVES.md)       | The one directory that imports React Aria and its companion packages.                  |
| [TESTING.md](TESTING.md)             | The testing helpers hosts use to drive the components in their own tests.              |
| [TOOLING.md](TOOLING.md)             | The checks and configuration the libraries built on this one share.                    |
| `<COMPONENT>.md`                     | One component's behaviour and **its hook list**, in the `## Hooks` table.              |

A component's hooks are listed only in its own spec. A family spec (for example a menu with items and sections) lists the hooks of every component in the family. No hook is declared in two specs.

Every component directory is the `Implementation:` of some requirement, and so is every util the package exports from `src/utils/index.ts`; internal helpers in `src/utils/` are covered through the requirements of the components that use them. `npm run check:specs` enforces both.

## File format

- File names are `UPPER-KEBAB.md`, named after the component (`BUTTON.md`, `DIALOG.md`).
- The first line is a `# Title` heading.
- Requirements are grouped under `## UIC-<AREA>-<n> - <Group title>` headings. Each requirement is a `### UIC-<AREA>-<n>.<m> - <Title>` heading followed by its statement, then two lines:

  ```markdown
  Implementation: `src/components/button/button.tsx`
  Verification: `src/components/button/button.test.tsx`, `e2e/button.spec.ts`
  ```

  - `<AREA>` is the spec's name in upper case (`BUTTON`, `DIALOG`, `HOOKS`, `PROVIDER`).
  - `Implementation:` lists the files that implement the requirement, each in backticks.
  - `Verification:` lists the tests that verify it, each in backticks. At least one of those tests names the requirement ID in a test title or comment.
  - Within a group, requirements are numbered from 1 without gaps and appear in number order, and groups appear in ascending order (gaps between group numbers are allowed). A requirement sits under its own group's heading.
  - IDs are never reused. A withdrawn requirement keeps its heading with a statement that starts with `Withdrawn.` and may say where the behaviour went. It needs no `Implementation:` or `Verification:` line and no test.

- Optional test sequences use `### UIC-<AREA>-T<n>.<m> - <Title>` headings for multi-step browser checks.
- A component spec ends with a `## Hooks` section holding one table:

  ```markdown
  ## Hooks

  | Hook                | Kind      | Values                          | Description                 |
  | ------------------- | --------- | ------------------------------- | --------------------------- |
  | `ui-button`         | root      | `button`                        | The `<button>` element.     |
  | `ui-button__icon`   | slot      |                                 | Leading or trailing glyph.  |
  | `data-variant`      | attribute | `primary`, `secondary`, `ghost` | Emphasis.                   |
  | `data-pressed`      | state     | `true`                          | While pressed (React Aria). |
  | `--ui-button-width` | property  |                                 | Measured width, in pixels.  |
  ```

  - `root`: a `ui-<component>` class. `slot`: a `ui-<component>__<slot>` class whose root is in the same table.
  - `attribute`: a `data-*` option the caller chooses (variant, size, orientation). `state`: a `data-*` state the component or React Aria sets.
  - `property`: a measured `--ui-*` custom property set inline.
  - `Values` lists the allowed values in backticks; empty means free text (an ID, a count). On a `root` or `slot` row it holds the part's shadcn/ui `data-slot` name, when it has one (HOOK-CONTRACT.md UIC-HOOKS-1.5).

`npm run check:specs` enforces this format, including the group headings and numbering, the existence of every listed path, that the listed tests name each ID, that every component directory is implemented by some spec, and that the reference stylesheet partials (`labs/reference/`) style every root and slot hook. The test helper `expectHooksMatchSpec` in `test/hooks.ts` fails a test when rendered markup carries a hook its spec does not declare.

## Host requirement IDs

Specs never mention a host application or its requirement IDs. A host that maps its own IDs to `UIC-` IDs keeps that map in its own repository.
