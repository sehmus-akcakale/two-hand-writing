import { codeProblem } from './code-problem.ts';
import { typingDrill } from './typing-drill.ts';
import { vocabulary } from './vocabulary.ts';

export { defineKind } from './define.ts';
export type { KindDefinition } from './define.ts';

/**
 * Every content kind the site knows. To add one, write its file, list it here
 * and register a brief component in apps/web/src/kinds. Nothing else changes:
 * see docs/adding-content.md.
 */
export const KINDS = [codeProblem, typingDrill, vocabulary] as const;

export type KindId = (typeof KINDS)[number]['id'];
export const KIND_IDS = KINDS.map((kind) => kind.id) as [KindId, ...KindId[]];
