import { compileScript } from '@thw/typing-engine';
import { expect, type Page } from '@playwright/test';

/** About 200 words per minute: quick, but below what the server calls impossible. */
const KEY_DELAY_MS = 50;

/** The keys a person presses for this exercise: indentation is filled in for them. */
export async function keysOf(page: Page, lesson: string, exercise: string): Promise<string> {
  const response = await page.request.get(`/api/v1/lessons/${lesson}`);
  expect(response.ok()).toBe(true);
  const detail = (await response.json()) as {
    lesson: { exercises: { id: string; text: string; format: 'code' | 'prose' }[] };
  };
  const found = detail.lesson.exercises.find(({ id }) => id === exercise);
  if (!found) throw new Error(`${lesson} has no exercise ${exercise}`);
  return compileScript(found.text, found.format)
    .cells.filter((cell) => !cell.auto)
    .map((cell) => cell.ch)
    .join('');
}

/** The word for each meaning of a vocabulary lesson, in the order of the lesson. */
export async function wordsOf(page: Page, lesson: string): Promise<Map<string, string>> {
  const response = await page.request.get(`/api/v1/lessons/${lesson}`);
  const detail = (await response.json()) as {
    lesson: { brief: { entries: { term: string; meaning: string }[] } };
  };
  return new Map(detail.lesson.brief.entries.map(({ term, meaning }) => [meaning, term]));
}

/** What a learner reads beside the lines, from top to bottom. */
export function meaningsShown(page: Page): Promise<string[]> {
  return page.locator('#practice [data-list] > div > :first-child').allInnerTexts();
}

export function answers(words: ReadonlyMap<string, string>, meanings: string[] = []): string {
  return meanings.map((meaning) => words.get(meaning) ?? `no word for ${meaning}`).join('\n');
}

/** The typing box takes the focus by itself; a learner must not have to click. */
export async function typeKeys(page: Page, keys: string): Promise<void> {
  await expect(page.getByRole('textbox', { name: /^Type / })).toBeFocused();
  await page.keyboard.type(keys, { delay: KEY_DELAY_MS });
}

/** Reports everything the browser complains about, including blocked scripts. */
export function collectProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  return problems;
}
