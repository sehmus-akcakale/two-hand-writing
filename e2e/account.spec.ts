import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { keysOf, typeKeys } from './typist.ts';

test('an account keeps guest practice, and signing out hides it', async ({ page, context }) => {
  const email = `e2e-${randomBytes(6).toString('hex')}@example.test`;
  // Made up for this run and never stored anywhere but in the test database.
  const password = randomBytes(12).toString('base64url');

  await page.goto('/learn/home-row?exercise=first-keys');
  await typeKeys(page, await keysOf(page, 'home-row', 'first-keys'));
  await expect(page.getByText(/^New personal best/)).toBeVisible();
  const [guest] = await context.cookies();
  expect(guest).toMatchObject({ httpOnly: true, sameSite: 'Lax' });

  await page.goto('/account');
  await expect(page.getByText('That practice moves into your new account.')).toBeVisible();
  await page.getByLabel('Name').fill('E2E Learner');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'E2E Learner' })).toBeHidden();
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'E2E Learner' })).toBeVisible();
  // A new session token, so one that was copied before is worthless.
  const [member] = await context.cookies();
  expect(member?.value).not.toBe(guest?.value);

  const totals = page.getByRole('list', { name: 'Totals' });
  await page.goto('/progress');
  await expect(totals).toContainText('1 exercise finished');

  await page.goto('/account');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Create an account' })).toBeVisible();
  await page.goto('/progress');
  await expect(page.getByRole('heading', { name: 'Nothing to show yet' })).toBeVisible();

  await page.goto('/account');
  await page.getByRole('group').getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email.toUpperCase());
  await page.getByLabel('Password').fill('not the password');
  const submit = page.locator('form').getByRole('button', { name: 'Sign in' });
  await submit.click();
  await expect(page.getByRole('alert').first()).toContainText('Email or password is wrong');
  await page.getByLabel('Password').fill(password);
  await submit.click();
  await expect(page.getByRole('heading', { name: 'E2E Learner' })).toBeVisible();
  await page.goto('/progress');
  await expect(totals).toContainText('1 exercise finished');

  await page.goto('/account');
  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('button', { name: 'Create an account' })).toBeVisible();
  const login = await page.request.post('/api/v1/auth/login', {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
    data: { email, password },
  });
  expect(login.status()).toBe(401);
});

test('preferences survive a reload without an account', async ({ page }) => {
  await page.goto('/account');
  await page.getByLabel('Keyboard layout').selectOption('tr-q');
  await page.getByLabel('Dark', { exact: true }).check();
  await page.reload();
  await expect(page.getByLabel('Keyboard layout')).toHaveValue('tr-q');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
