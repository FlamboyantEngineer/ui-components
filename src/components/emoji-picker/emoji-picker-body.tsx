'use client';

import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { StatusRegion } from '../../utils/status-region.js';
import { PlainTabsList, Tabs, TabsContent, TabsTrigger } from '../tabs/tabs.js';
import { EmojiGrid } from './emoji-grid.js';
import { useEmojiPickerContext } from './emoji-picker-context.js';
import { emojiPickerHooks as hooks } from './emoji-picker-hooks.js';

/** The body part: caller attributes and class go on the element it shows. */
export type EmojiPickerBodyProps = RefProps<HTMLDivElement> & BaseProps;

const categoryIcons = new Map<string, string>([
  ['recent', '🕘'],
  ['custom', '✨'],
  ['smileys', '😀'],
  ['people', '👋'],
  ['nature', '🐻'],
  ['food', '🍔'],
  ['travel', '🚗'],
  ['activities', '⚽'],
  ['objects', '💡'],
  ['symbols', '🔣'],
  ['flags', '🏁'],
]);

function EmojiTabs({ className, ...rest }: EmojiPickerBodyProps) {
  const strings = useText(commonStrings, contentStrings);
  const { tabs, tab, setTabId, grid } = useEmojiPickerContext();
  return (
    <Tabs
      {...rest}
      size="sm"
      className={hooks.slot('categories', undefined, className).className}
      selectedKey={tab?.id}
      onSelectionChange={(key) => setTabId(String(key))}
    >
      <PlainTabsList aria-label={strings.emojiCategories}>
        {tabs.map(({ id }) => (
          <TabsTrigger key={id} id={id} icon={<span>{categoryIcons.get(id)}</span>}>
            {strings.emojiCategory(id)}
          </TabsTrigger>
        ))}
      </PlainTabsList>
      {tabs.map(({ id, entries }) => (
        <TabsContent key={id} id={id}>
          <EmojiGrid {...grid} label={strings.emojiCategory(id)} entries={entries} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** The loading or failure message, the category tabs, or the search results. */
export function EmojiPickerBody({ className, ...rest }: EmojiPickerBodyProps) {
  const strings = useText(commonStrings, contentStrings);
  const { data, search, grid } = useEmojiPickerContext();
  let message: string | undefined;
  if (data.failed) message = strings.emojiLoadFailed;
  else if (!data.emoji) message = strings.loading;
  else if (search.isSearching && search.results.length === 0) message = strings.noResults;
  const body = search.isSearching ? (
    <EmojiGrid
      {...grid}
      {...rest}
      className={className}
      label={strings.emojiCategory('search')}
      entries={search.results}
    />
  ) : (
    <EmojiTabs {...rest} className={className} />
  );
  return (
    <>
      <StatusRegion>
        {message === undefined ? null : (
          <div {...rest} {...hooks.slot('message', undefined, className)}>
            {message}
          </div>
        )}
      </StatusRegion>
      {message === undefined ? body : null}
    </>
  );
}
