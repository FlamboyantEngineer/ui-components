# Host compositions

Load the package reference stylesheet once, then compose reusable controls with `Stack`, `Cluster`, `Grid`, `ToolbarRow`, `Card` and `Dialog`. Their layout props provide spacing, alignment, wrapping and form geometry. The examples below use those shared styles directly. A host owns its data, saved snapshots, validation, network requests and application policy next to the callbacks that change them.

Open [Collection compositions](../labs/composition-collections.html) or [Editor compositions](../labs/composition-editors.html) to try every recipe. Both labs retain their initial examples at compact and wide viewport widths; tables, editors and visualizations keep their contained scrollers where needed. Each named export is an independent sample to adapt. The controls own generic interaction lifecycles; [Editor integration](EDITOR-INTEGRATION.md) identifies their callback contracts so consumers keep only data and policy.

| Pattern                               | Copyable recipe                                                                                                                | Reusable controls                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Grouped activity                      | `ActivityCollectionRecipe` in [collection feeds](../labs/src/composition-collections-feeds.tsx)                                | ListView, ListViewSection, ListViewItem                           |
| Before/after values                   | `ChangeCollectionRecipe` in [collection feeds](../labs/src/composition-collections-feeds.tsx)                                  | Stack and Cluster with shared dividers                            |
| Dismissible updates                   | `NotificationCollectionRecipe` in [collection feeds](../labs/src/composition-collections-feeds.tsx)                            | ListView selection and Button actions                             |
| Revision comparison and restore       | `RevisionCollectionRecipe` in [collection feeds](../labs/src/composition-collections-feeds.tsx)                                | Tree filtering, selection and rename; Dialog async action         |
| Display choices                       | `DisplayCollectionRecipe` in [collection options](../labs/src/composition-collections-options.tsx)                             | Checkbox and SelectField                                          |
| Saved views                           | `ViewCollectionRecipe` in [saved view state](../labs/src/composition-collections-views.tsx)                                    | SelectField, Menu, Dialog and TextField                           |
| Column assignments                    | `MappingCollectionRecipe` in [collection options](../labs/src/composition-collections-options.tsx)                             | Table, SelectField and InlineError                                |
| Editable and inherited grants         | `PermissionCollectionRecipe` in [collection options](../labs/src/composition-collections-options.tsx)                          | Table with independently accessible Checkbox controls             |
| Related bounds                        | `ConstraintCollectionRecipe` in [collection options](../labs/src/composition-collections-options.tsx)                          | NumberField and responsive Grid                                   |
| Source selection and query submission | `SnippetCollectionRecipe` and `QueryCollectionRecipe` in [collection editors](../labs/src/composition-collections-editors.tsx) | SelectField, CodeEditor and Button                                |
| Collection creation and rename        | `FolderCollectionRecipe` in [collection editors](../labs/src/composition-collections-editors.tsx)                              | Tree, SearchField, Dialog and TextField                           |
| Calendar and timeline drafts          | `CalendarEditorComposition` and `TimelineEditorComposition` in [editor forms](../labs/src/composition-editors.tsx)             | CalendarView or Timeline with Dialog, TextField and DateTimeField |
| Asset placement                       | `AssetPlacementComposition` in [editor forms](../labs/src/composition-editors.tsx)                                             | AssetPicker, NumberField, Checkbox and SegmentedChoice            |
| Ordered typed rows                    | `FieldRowsComposition` in [editor forms](../labs/src/composition-editors.tsx)                                                  | Fieldset, SelectField, NumberField and Button                     |
| Raw source and address                | `FormulaBarComposition` in [editor actions](../labs/src/composition-editors-grid.tsx)                                          | TextField, CodeEditor and Button                                  |
| Selected-row actions and CSV scope    | `TableWorkflowComposition` in [editor actions](../labs/src/composition-editors-grid.tsx)                                       | Table selection/editing, TextField, Button and formatTableCsv     |
| Graph and ordered sequence            | `StateMachineComposition` in [editor actions](../labs/src/composition-editors-grid.tsx)                                        | StateMachineGraph and StateMachineSequence                        |

Keep the recipe's state with the host. A network-backed rename can return a promise; Tree retains its draft, displays rejection feedback and lets Enter retry; an obsolete request cannot close a later editing session. The revision recipe maps the host's hierarchy to Tree with multiple selection and controlled expansion; a host can instead flatten the expanded subset into ListView sections, and filtering and folding named versions stay small projections over its revision data. A confirmation's Dialog primary action can await a host operation and close after acceptance. The host decides how saved views become dirty, which permissions are inherited, whether a mapping is complete, and which rows an export includes. Selection, keyboard navigation, focus return and overlay behavior continue to come from the controls.

For timed events use DateTimeField's `date-time-range` with the calendar's `timeZone`. Decide whether storage represents a wall clock, an offset or a named zone. All-day ends are inclusive; timed ends are exclusive. A milestone uses a single date rather than a bar's range. Asset placement similarly keeps alternative-text policy and dimension constraints in the host after AssetPicker supplies the selected item.

A source editor keeps the active address, raw draft and committed value together. CodeEditor supplies editing and completion; Apply commits the raw string and Escape or Cancel restores it. CodeEditor `onSubmit(value)` handles Enter for a single line and Ctrl/Cmd+Enter for multiple lines, after completion acceptance and outside input-method composition. The host owns evaluation and insertion policy. CSV helpers return text; the host chooses its row scope, preview, destination and download policy.

[Additional editor guidance](WIDGET-COMPOSITIONS.md) covers time representation, source insertion and CSV destination decisions. [Workflow compositions](../labs/composition-workflows.html) show identity, page regions, counted filters and actions using the same controls and reference stylesheet.

For an application skip link, wrap a `Link` to the focusable main region in `VisuallyHidden isFocusable revealPlacement="overlay"`. The shared reference stylesheet reveals its chip at the viewport's logical start without shifting the header or main content. The default `revealPlacement="flow"` remains useful when revealed content should occupy space. `FrameComposition` in [workflow recipes](../labs/src/composition-workflows-display.tsx) shows the complete page regions and skip target.

## Tabs in a sized pane

A tab strip above a long panel used to need a wrapper and custom rules for flex sizing, padding and overflow. Give a parent a definite height and use `<Tabs layout="fill">` with the reference stylesheet. The panel can scroll or hold a full-height viewer with its own scroll surface. Custom stylesheets can select `[data-layout="fill"]` on the root.

The host previously had to build bulk actions in `getMenuItems` and calculate which tabs could close. Now one handler receives the gesture and every affected key, including tabs in overflow.

```tsx
<Tabs layout="fill">
  <TabsList
    aria-label="Open sections"
    onRemoveTabs={({ keys }) => setPages((open) => open.filter((page) => !keys.includes(page.id)))}
  >
    {pages.map((page) => (
      <TabsTrigger
        key={page.id}
        id={page.id}
        isPinned={page.pinned}
        isRemovable={page.canClose}
        isDisabled={page.disabled}
      >
        {page.title}
      </TabsTrigger>
    ))}
  </TabsList>
  {pages.map((page) => (
    <TabsContent key={page.id} id={page.id}>
      {page.content}
    </TabsContent>
  ))}
</Tabs>
```

Each request also gives the initiating tab's `key` and the operation `type` (`close`, `close-others` or `close-all`). Use `onRemove` alone for single-key removal. Passing `onRemoveTabs` routes all closing gestures to that handler, including the close mark and Delete. The host can decline a request by leaving the collection unchanged. Try the [interactive example](../labs/src/tabs-fill.tsx) in the [Tabs lab](../labs/tabs.html).
