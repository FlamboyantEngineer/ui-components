---
'@flamboyantengineer/ui-components': patch
---

`PivotTable`: two values over one field, such as its sum and its count, sort apart, each up, down and back to unsorted. A sort names the second one `<field>#2`, unless it has an `id`; the first keeps the field's name, so stored sorts still work.

`DashboardGrid`: shrinking a tile that is stored smaller than its minimum, or changing its other side, no longer makes it larger and moves the tiles below.

`SplitTabs`: tabs whose panels are the same component no longer share what was typed or opened in them.

`Tabs`: a `Tabs` inside a popover or dialog that a tab list opened draws its own tabs, where it drew none.

`SplitView`: a pane's `minSize`, `maxSize` or `collapsedSize` that is not a finite number reads as its default, instead of leaving the panes without a size.

`Tree`, `ListView` and `Board`: a virtualized tree or list, and the cells of a board whose columns share its width, narrow again with the column around them after it was wide.

`Tree`: a tree of more than 100 rows whose labels wrap draws only the rows in view and gives each the height its label needs. Set `rowHeight` or `virtualized={false}` to draw every row.

`PropertyPanel`, `PropertyScope` and `Tree`: text in a popover, menu, dialog or drawer opened from a filtered row is no longer marked where it matches the query.

Labs: the lab bar shows the label of the chosen theme in forced colors.
