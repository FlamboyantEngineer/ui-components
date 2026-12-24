'use client';

import { useMemo } from 'react';
import { useEqualValue } from '../../../utils/use-equal-value.js';
import { useLatest } from '../../../utils/use-latest.js';
import { useStableArray } from '../../../utils/use-stable-array.js';
import { tokenTriggers } from '../composer-message.js';
import {
  type MessageComposerTrigger,
  toBuiltInVocabulary,
  toTriggerVocabulary,
} from './composer-triggers.js';
import type { MessageComposerCommand, MessageComposerMention } from './rich-message-composer.js';

interface VocabularySources {
  mentions: readonly MessageComposerMention[] | undefined;
  commands: readonly MessageComposerCommand[] | undefined;
  triggers: readonly MessageComposerTrigger[] | undefined;
}

/** The vocabularies in the order a character finds them: the host's first, then `@` and `/`. */
function toVocabularies({ mentions = [], commands = [], triggers = [] }: VocabularySources) {
  const vocabularies = triggers.map(toTriggerVocabulary);
  const taken = new Set(vocabularies.map((vocabulary) => vocabulary.character));
  if (mentions.length > 0 && !taken.has(tokenTriggers.mention)) {
    const people = mentions.map((source) => ({
      id: `mention:${source.id}`,
      label: source.label,
      description: source.description,
      kind: 'mention' as const,
      pill: { kind: 'mention' as const, id: source.id, label: source.label },
      source,
    }));
    vocabularies.push(toBuiltInVocabulary('mention', people));
  }
  if (commands.length > 0 && !taken.has(tokenTriggers.command)) {
    const actions = commands.map((source) => ({
      id: `command:${source.id}`,
      label: `${tokenTriggers.command}${source.label}`,
      description: source.description,
      kind: 'command' as const,
      pill: { kind: 'command' as const, id: source.id, label: source.label },
      run: source.onRun,
    }));
    vocabularies.push(toBuiltInVocabulary('command', actions));
  }
  return vocabularies;
}

const noEntries: readonly never[] = [];

/** Whether two host triggers open the same vocabulary, whatever their functions' identities. */
function isSameTriggerShape(
  left: readonly MessageComposerTrigger[],
  right: readonly MessageComposerTrigger[],
): boolean {
  return (
    left.length === right.length &&
    left.every((trigger, at) => {
      const other = right[at];
      return (
        other !== undefined &&
        trigger.id === other.id &&
        trigger.character === other.character &&
        trigger.allowsSpaces === other.allowsSpaces &&
        trigger.label === other.label &&
        trigger.insertsReferences === other.insertsReferences
      );
    })
  );
}

/**
 * The vocabularies, kept while what they offer is the same: equal mention and command lists, and
 * host triggers with the same ids and characters, so a host that passes them inline does not restart
 * a lookup (and empty the open list) on each of its renders. A host trigger's lookup calls the
 * `getCompletions` of the latest render.
 */
export function useStableVocabularies(options: VocabularySources) {
  const mentions = useStableArray(options.mentions ?? noEntries);
  const commands = useStableArray(options.commands ?? noEntries);
  const triggers = useEqualValue(options.triggers ?? noEntries, isSameTriggerShape);
  const latestTriggers = useLatest(options.triggers ?? noEntries);
  return useMemo(() => {
    const current = triggers.map((trigger): MessageComposerTrigger => ({
      ...trigger,
      getCompletions: (query, context) => {
        const latest = latestTriggers.current.find((entry) => entry.id === trigger.id);
        return (latest ?? trigger).getCompletions(query, context);
      },
    }));
    return toVocabularies({ mentions, commands, triggers: current });
  }, [mentions, commands, triggers, latestTriggers]);
}
