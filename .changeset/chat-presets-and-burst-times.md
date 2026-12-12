---
'@flamboyantengineer/ui-components': minor
---

Chat: add `preset` (`standard` for people with or without agents, without the agent controls; `assistant` for a person and an agent, without avatars or author names, with the "+" menu's commands and sending options and the model picker) and `groupGap`. Message times now default to the line under the bubble, shown on hover, and only on the last message of a burst (one author's messages within five minutes); `showsEveryTime` shows each one. Thinking shows only its fading text by default: `thinkingIcon` and the status line's `icon` take `true` for the spinner, and `ChatReasoning` and `ActivityDisclosure` take `showSpinner`. New `modelPicker` draws a model and effort picker in the composer, and `showCommandMenu` lists `commands` in the "+" menu. Every scrollbar inside a chat is the thin one in the reference and shadcn styles.
