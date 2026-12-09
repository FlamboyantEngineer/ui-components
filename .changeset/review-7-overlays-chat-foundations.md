---
'@flamboyantengineer/ui-components': minor
---

Overlays, chat, layout and foundations (review 7, slice D):

- `UiProvider` takes `translation` (`{ language, messages }`, made with the new `defineTranslation`) in place of `messagesLocale`; the shipped `en`, `es`, `fr` and `ja` are translations, so their messages are `fr.messages`.
- A controlled value whose caller stops passing it keeps the last controlled value instead of going back to the first render's default, in `useControllableState` and `useFieldState`, with a development warning.
- Buttons that their own press disables keep focus (transfer list, period picker, PDF toolbar, signature pad, code editor Format); a pressed control that disappears hands focus to a neighbour (chat Load more and Retry, comment thread Resolve, image Reload).
- Drawer: Escape and a second click while the sheet slides in act on the opening sheet.
- Scroll region thumbs: Page Up and Page Down follow the inline direction right to left, and a thumb inside a collection row keeps its keys.
- Menu and command palette draw only the entries that changed; the rich composer keeps its completions for inline vocabularies; the announcer, mini-app restarts, questionnaire focus, dock panel arrows and split sizes beside a collapsed pane are fixed.
