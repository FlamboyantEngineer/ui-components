/** The separator `formatPath` joins labels with. */
export const PATH_SEPARATOR = '/';

export interface FormatPathOptions {
  /** Start the text with the separator. */
  rooted?: boolean | undefined;
  /** Text for a path with no labels. Defaults to the separator when rooted, else empty. */
  emptyLabel?: string | undefined;
}

/**
 * Display text for a location: nonblank trimmed labels joined with `/`. A string is split on `/`;
 * array entries stay whole, so labels that contain slashes (URLs, file names) are kept as they are.
 */
export function formatPath(
  path: string | readonly string[] | null | undefined,
  options: FormatPathOptions = {},
): string {
  const labels = (typeof path === 'string' ? path.split(PATH_SEPARATOR) : (path ?? []))
    .map((label) => label.trim())
    .filter(Boolean);
  if (labels.length === 0) return options.emptyLabel ?? (options.rooted ? PATH_SEPARATOR : '');
  return `${options.rooted ? PATH_SEPARATOR : ''}${labels.join(PATH_SEPARATOR)}`;
}
