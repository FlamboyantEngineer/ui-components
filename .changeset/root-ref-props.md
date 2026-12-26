---
'@flamboyantengineer/ui-components': minor
---

Every component that renders a root element declares its `ref` one way, through the new exported `RefProps<E>`. `Board`, `Table`, `RelationMatrix`, `RelationColumns`, `CalendarView`, `Carousel`, `Outline`, `CommentThread`, `CommentThreadReply`, `CommentComposer`, `PivotTable`, `DiagramCanvas`, `TextDiff`, `MergeView`, `RedlineCompare`, `DescriptionList`, `ReactionBar`, `TreeCompare`, `StateMachineGraph` and `StateMachineSequence` now take a `ref` to their root, so hosts can measure or scroll to them without a wrapper.
