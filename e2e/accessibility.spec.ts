import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { collectProblems, keysOf, typeKeys } from './typist.ts';

/** WCAG 2.2 AA, as far as a program can check it. */
const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const PAGES = [
  '/',
  '/learn',
  '/learn?q=palindrome&difficulty=easy',
  '/learn/two-sum',
  '/learn/two-sum?stage=fade',
  '/learn/home-row?stage=recall',
  '/learn/italian-greetings',
  '/learn/italian-greetings?exercise=sentences&stage=recall',
  '/progress',
  '/account',
  '/about',
];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });
    for (const path of PAGES) {
      test(`${path} has no accessibility violations`, async ({ page }) => {
        const problems = collectProblems(page);
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(
          page.getByText(/^(Loading your progress|Looking for your account)/),
        ).toHaveCount(0);
        const { violations } = await new AxeBuilder({ page }).withTags(RULES).analyze();
        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
        expect(problems).toEqual([]);
      });
    }
  });
}

test('the result and the filled progress page have no violations', async ({ page }) => {
  await page.goto('/learn/home-row?exercise=first-keys');
  await typeKeys(page, await keysOf(page, 'home-row', 'first-keys'));
  await expect(page.getByText(/^New personal best/)).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(RULES).analyze();
  expect(result.violations.map(({ id }) => id)).toEqual([]);

  await page.goto('/progress');
  await expect(page.getByRole('list', { name: 'Totals' })).toBeVisible();
  const progress = await new AxeBuilder({ page }).withTags(RULES).analyze();
  expect(progress.violations.map(({ id }) => id)).toEqual([]);
});

test('Tab leaves the typing box, so nobody is trapped in it', async ({ page }) => {
  await page.goto('/learn/two-sum');
  const box = page.getByRole('textbox', { name: /^Type / });
  await expect(box).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(box).not.toBeFocused();
});

test('a phone shows no sideways scrolling', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const page = await context.newPage();
  for (const path of PAGES) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await context.close();
});
