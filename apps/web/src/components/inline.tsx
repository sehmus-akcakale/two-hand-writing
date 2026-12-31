import { Fragment } from 'react';

export type InlinePart = { code: false; text: string } | { code: true; text: string };

/**
 * Content may contain `code` in backticks and nothing else. A backtick without
 * a partner stays a normal character.
 */
export function parseInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let rest = 0;
  for (const match of text.matchAll(/`([^`]+)`/g)) {
    if (match.index > rest) parts.push({ code: false, text: text.slice(rest, match.index) });
    parts.push({ code: true, text: match[1] ?? '' });
    rest = match.index + match[0].length;
  }
  if (rest < text.length) parts.push({ code: false, text: text.slice(rest) });
  return parts;
}

interface InlineProps {
  text: string;
  /** Show the code as a blank of the same length: it would be the answer. */
  hideCode?: boolean;
}

export function Inline({ text, hideCode = false }: InlineProps) {
  return parseInline(text).map((part, index) => {
    if (!part.code) return <Fragment key={index}>{part.text}</Fragment>;
    if (!hideCode) return <code key={index}>{part.text}</code>;
    return (
      <Fragment key={index}>
        <code aria-hidden="true">{'_'.repeat(part.text.length)}</code>
        <span className="visually-hidden">blank</span>
      </Fragment>
    );
  });
}
