import { createHighlighterCore, type HighlighterCore, type ThemeRegistration } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import type { TokenClass } from '../shared/tokens.ts';

/**
 * Syntax colours are worked out here, so the browser downloads no highlighter.
 * The result is one digit per character of the text: small, and easy to look
 * up while typing.
 *
 * To support another language, add its grammar. Unknown languages stay plain.
 */
const grammars = {
  python: () => import('shiki/langs/python.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  java: () => import('shiki/langs/java.mjs'),
};

/** The theme does not hold colours but class numbers, read back below. */
const classColor = (token: TokenClass) => `#00000${token}`;
const theme: ThemeRegistration = {
  name: 'classes',
  type: 'light',
  fg: classColor('0'),
  bg: '#ffffff',
  settings: [
    { settings: { foreground: classColor('0') } },
    {
      scope: ['keyword.control', 'keyword.operator.new', 'keyword.operator.logical.python'],
      settings: { foreground: classColor('1') },
    },
    {
      scope: ['storage', 'keyword.other', 'keyword.operator.expression'],
      settings: { foreground: classColor('1') },
    },
    {
      // Java marks class names as storage. They are names, not keywords.
      scope: ['storage.type.java', 'storage.type.generic.java', 'storage.type.object.array.java'],
      settings: { foreground: classColor('4') },
    },
    {
      scope: ['storage.type.primitive.java', 'storage.type.function.arrow'],
      settings: { foreground: classColor('1') },
    },
    {
      scope: ['string', 'punctuation.definition.string'],
      settings: { foreground: classColor('2') },
    },
    {
      scope: ['constant.numeric', 'constant.language', 'constant.character'],
      settings: { foreground: classColor('3') },
    },
    {
      scope: ['entity.name.function', 'entity.name.type', 'entity.name.class', 'support.function'],
      settings: { foreground: classColor('4') },
    },
    { scope: ['comment'], settings: { foreground: classColor('5') } },
  ],
};

let highlighter: Promise<HighlighterCore> | undefined;

function getHighlighter(): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [theme],
    langs: Object.values(grammars),
    engine: createJavaScriptRegexEngine(),
  });
  return highlighter;
}

/** One token class per UTF-16 unit of `text`, or null when there is no grammar. */
export async function tokenClasses(text: string, language: string): Promise<string | null> {
  if (!Object.hasOwn(grammars, language)) return null;
  const { codeToTokensBase } = await getHighlighter();
  const lines = codeToTokensBase(text, { lang: language, theme: 'classes' });
  return lines
    .map((line) =>
      line.map((token) => (token.color?.at(-1) ?? '0').repeat(token.content.length)).join(''),
    )
    .join('0');
}
