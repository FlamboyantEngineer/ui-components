'use client';

import { useIsClient } from '../../utils/use-is-client.js';
import { getShortcutPlatform, type ShortcutPlatform } from './shortcut-format.js';

/** The detected platform: the server's notation while hydrating, the browser's once hydrated. */
export function useDetectedPlatform(): ShortcutPlatform {
  // Detection without a browser reports `linux`, so the server and hydration render the same.
  return useIsClient() ? getShortcutPlatform() : 'linux';
}
