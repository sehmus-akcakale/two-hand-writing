/** Syntax classes, as a digit per character. See server/highlight.ts. */
export const TOKEN_NAMES = {
  '0': 'plain',
  '1': 'keyword',
  '2': 'string',
  '3': 'literal',
  '4': 'name',
  '5': 'comment',
} as const;

export type TokenClass = keyof typeof TOKEN_NAMES;
