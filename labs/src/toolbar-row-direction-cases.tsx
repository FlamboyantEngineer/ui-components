// A case of the toolbar row lab for right-to-left pages.
import { Button } from '../../src/components/button/button.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { ToolbarRow } from '../../src/components/toolbar-row/index.js';
import { RedoGlyph, UndoGlyph } from '../../src/core/glyphs.js';
import { UiProvider } from '../../src/core/provider.js';

/**
 * A search field among tools on a right-to-left page: Left crosses the text towards its end, then
 * moves to the tool on the left; Right crosses it towards its start, then moves to the right.
 */
export function ToolbarRightToLeft() {
  return (
    <UiProvider locale="he-IL">
      <div dir="rtl" data-lab-case="right-to-left" style={{ width: 420 }}>
        <ToolbarRow aria-label="כלי חיפוש" justify="start" space="xs">
          <Button icon={UndoGlyph} label="בטל" size="sm" />
          <TextField label="חיפוש" labelLayout="control-only" defaultValue="שלום" />
          <Button icon={RedoGlyph} label="בצע שוב" size="sm" />
        </ToolbarRow>
      </div>
    </UiProvider>
  );
}
