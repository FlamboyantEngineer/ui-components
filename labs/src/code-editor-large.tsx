// A Code Editor case with thousands of lines, opened on demand, for typing and scrolling at scale.

import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { CodeEditor } from '../../src/components/code-editor/code-editor.js';
import { LabSection } from './chrome/index.js';

const lineCount = 5000;

/** A long JavaScript source: plain statements with strings, numbers and comments, a block comment every 50 lines. */
function makeSource() {
  return Array.from({ length: lineCount }, (_, index) =>
    index % 50 === 0
      ? `/* Basket ${index / 50 + 1}:\n   pears and plums */`
      : `let basket${index} = pick("pears", ${index}) // row ${index}`,
  ).join('\n');
}

function LargeEditor() {
  const [value, setValue] = useState(makeSource);
  return (
    <CodeEditor
      variant="surface"
      aria-label="Large source"
      data-lab-editor="large"
      language="javascript"
      lineNumbers
      size="sm"
      value={value}
      onChange={setValue}
    />
  );
}

/** The large source, shown after a press so the rest of the lab opens quickly. */
export function CodeEditorLargeSection() {
  const [isShown, setShown] = useState(false);
  return (
    <LabSection
      title="Large source"
      description={`About ${lineCount.toLocaleString('en')} lines of JavaScript. Only the lines near the viewport are drawn token by token. Type anywhere: a key draws again only the lines it changes, and moving the caret draws nothing.`}
    >
      <div data-lab-demo="large">
        {isShown ? (
          <LargeEditor />
        ) : (
          <Button size="sm" onPress={() => setShown(true)}>
            Show the large source
          </Button>
        )}
      </div>
    </LabSection>
  );
}
