import { expect, test } from '@playwright/test';
import { answers, collectProblems, keysOf, meaningsShown, typeKeys, wordsOf } from './typist.ts';

/** What the site is for: type a solution, fill its gaps, write it from memory. */

test('a visitor learns Two Sum in three stages without an account', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = collectProblems(page);
  const keys = await keysOf(page, 'two-sum', 'python');

  await page.goto('/learn/two-sum?exercise=python');
  await typeKeys(page, keys);
  await expect(page.getByRole('heading', { name: 'Shadow passed' })).toBeFocused();
  await expect(page.getByText(/^New personal best: \d+ words per minute/)).toBeVisible();

  await page.getByRole('button', { name: 'Continue with Gaps' }).click();
  await typeKeys(page, keys);
  await expect(page.getByRole('heading', { name: 'Gaps passed' })).toBeVisible();

  await page.getByRole('button', { name: 'Continue with Recall' }).click();
  await expect(page.getByText('The text is hidden.', { exact: false })).toBeAttached();
  await typeKeys(page, keys);
  await expect(page.getByRole('heading', { name: 'Recall passed' })).toBeVisible();
  await expect(page.getByText('Next review: tomorrow.', { exact: false })).toBeVisible();

  await page.goto('/progress');
  await expect(page.getByRole('list', { name: 'Totals' })).toContainText('3 exercises finished');
  await expect(page.getByRole('row', { name: /Two Sum/ })).toContainText('Recall (3 of 3)');
  await page.getByRole('row').getByRole('link', { name: 'Two Sum' }).click();
  await expect(page.getByRole('radio', { name: 'Recall' })).toBeChecked();
  expect(problems).toEqual([]);
});

test('a visitor learns ten Italian words, in another order each time', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = collectProblems(page);
  const words = await wordsOf(page, 'italian-greetings');

  await page.goto('/learn/italian-greetings');
  const orders = [await meaningsShown(page)];
  expect(orders[0]).toEqual([...words.keys()]);
  await typeKeys(page, answers(words, orders[0]));
  await expect(page.getByRole('heading', { name: 'Shadow passed' })).toBeVisible();

  for (const [button, passed] of [
    ['Continue with Gaps', 'Gaps passed'],
    ['Continue with Recall', 'Recall passed'],
  ] as const) {
    await page.getByRole('button', { name: button }).click();
    const order = await meaningsShown(page);
    orders.push(order);
    await typeKeys(page, answers(words, order));
    await expect(page.getByRole('heading', { name: passed })).toBeVisible();
  }
  expect(new Set(orders.map(String)).size).toBe(3);

  await page.getByRole('button', { name: 'Next: Sentences' }).click();
  await expect(page.getByRole('radio', { name: 'Shadow' })).toBeChecked();
  await expect(page.getByText('Ciao, come stai?').first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('a review of a word list starts in a new order', async ({ page }) => {
  const problems = collectProblems(page);
  const orders = new Set<string>();
  for (let visit = 0; visit < 3; visit += 1) {
    await page.goto('/learn/italian-greetings?exercise=words&stage=recall');
    await expect(page.getByRole('textbox', { name: /^Type / })).toBeFocused();
    orders.add(String(await meaningsShown(page)));
    await expect(page.locator('#practice')).not.toContainText('buongiorno');
  }
  expect(orders.size).toBeGreaterThan(1);
  expect(problems).toEqual([]);
});

test('mistakes are counted, can be corrected, and pasting is refused', async ({ page }) => {
  const keys = await keysOf(page, 'two-sum', 'python');
  await page.goto('/learn/two-sum?exercise=python');
  await typeKeys(page, 'xx');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');

  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'def two_sum');
    document.activeElement?.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.getByText('Pasting is off here')).toBeVisible();

  await typeKeys(page, keys);
  await expect(page.getByRole('heading', { name: 'Shadow passed' })).toBeVisible();
  const accuracy = page.locator('dl div', { hasText: 'Accuracy' }).locator('dd');
  await expect(accuracy).not.toHaveText('100%');
});

test('a run with a hint for every word is finished but not passed', async ({ page }) => {
  const keys = await keysOf(page, 'home-row', 'first-keys');
  await page.goto('/learn/home-row?exercise=first-keys&stage=recall');
  for (const word of keys.match(/\S+\s*/g) ?? []) {
    await page.keyboard.press('Control+Enter');
    await typeKeys(page, word);
  }
  await expect(page.getByRole('heading', { name: 'Finished, not passed yet' })).toBeVisible();
});

test('typing works when the result cannot be saved, and the page says so', async ({ page }) => {
  await page.route('**/api/v1/attempts**', (route) => route.abort());
  const keys = await keysOf(page, 'home-row', 'first-keys');
  await page.goto('/learn/home-row?exercise=first-keys');
  await typeKeys(page, keys);
  await expect(page.getByRole('heading', { name: 'Shadow passed' })).toBeVisible();
  await expect(page.getByText('This result was not saved.')).toBeVisible();
});

test('lessons can be searched', async ({ page }) => {
  await page.goto('/learn');
  await expect(page.getByRole('status')).toContainText('33 lessons');
  await page.getByRole('searchbox').or(page.getByLabel('Search')).first().fill('palindrome');
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Valid Palindrome']);
  await page.getByRole('link', { name: 'Valid Palindrome' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Valid Palindrome' })).toBeVisible();
});

test('an unknown lesson is a real 404', async ({ page }) => {
  const response = await page.goto('/learn/no-such-lesson');
  expect(response?.status()).toBe(404);
});

test('a link with a filter shows only the matching lessons, without a jump', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = { shift: 0 };
    Object.assign(window, { seen });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        seen.shift += (entry as unknown as { value: number }).value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/learn?q=palindrome&difficulty=easy');
  await expect(page.getByRole('status')).toContainText('1 of 33 lessons');
  await expect(page.getByRole('link', { name: 'Valid Palindrome' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Two Sum' })).toBeHidden();
  const shift = await page.evaluate(
    () => (window as unknown as { seen: { shift: number } }).seen.shift,
  );
  expect(shift).toBeLessThan(0.1);
});
