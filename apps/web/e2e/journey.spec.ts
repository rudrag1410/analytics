import { DENIED_CONSENT } from '@habitloop/analytics';
import { expect, test, type Page } from '@playwright/test';
import { setConsentCookie } from './analytics';

// The consent flow has its own spec; here the visitor has already declined analytics.
test.beforeEach(async ({ context }) => {
  await setConsentCookie(context, DENIED_CONSENT);
});

const shots = process.env.SCREENSHOT_DIR;
async function shot(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

test('sign up → onboarding → first habit → check in → limit → log out', async ({ page }) => {
  const email = `e2e-${crypto.randomUUID()}@example.com`;
  const password = 'a-long-enough-password';

  // Landing → signup
  await page.goto('/');
  await shot(page, '01-landing');
  await page.locator('[data-cta-id="hero_start_free"]').click();
  await expect(page).toHaveURL(/\/signup$/);

  await page.getByLabel('Name (optional)').fill('Ada Lovelace');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await shot(page, '02-signup');
  await page.getByRole('button', { name: 'Create account' }).click();

  // Onboarding step 1: goal
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByText('Step 1 of 3')).toBeVisible();
  await page.getByText('Health', { exact: true }).click();
  await shot(page, '03-onboarding-goal');
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 2: first habit (pick a suggestion)
  await expect(page.getByText('Step 2 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Drink 2L of water' }).click();
  await expect(page.getByLabel('Habit', { exact: true })).toHaveValue('Drink 2L of water');
  await shot(page, '04-onboarding-habit');
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 3: reminder
  await expect(page.getByText('Step 3 of 3')).toBeVisible();
  await shot(page, '05-onboarding-reminder');
  await page.getByRole('button', { name: 'Finish' }).click();

  // Dashboard: the habit exists, check in
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: /Ada/ })).toBeVisible();
  const card = page.getByTestId('habit-card').filter({ hasText: 'Drink 2L of water' });
  await expect(card.getByTestId('streak')).toHaveText('No streak yet');
  await card.getByRole('button', { name: 'Check in' }).click();
  await expect(card.getByText('Done')).toBeVisible();
  await expect(card.getByTestId('streak')).toHaveText('1 day streak');
  await expect(page.getByTestId('progress-summary')).toHaveText('All done for today. Nice.');

  // Persisted server-side
  await page.reload();
  await expect(card.getByTestId('streak')).toHaveText('1 day streak');
  await shot(page, '06-dashboard-checked-in');

  // Two more habits, then the free limit
  for (const name of ['Walk 20 minutes', 'Read 10 pages']) {
    await page.getByRole('button', { name: 'New habit' }).click();
    await page.getByRole('dialog').getByLabel('Habit', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Create habit' }).click();
    await expect(page.getByTestId('habit-card').filter({ hasText: name })).toBeVisible();
  }
  await page.getByRole('button', { name: 'New habit' }).click();
  await page.getByRole('dialog').getByLabel('Habit', { exact: true }).fill('One habit too many');
  await page.getByRole('button', { name: 'Create habit' }).click();
  await expect(page.getByText('You have used all 3 free habits')).toBeVisible();
  await shot(page, '07-habit-limit');
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByTestId('habit-card')).toHaveCount(3);

  // Settings → log out → protected pages redirect to login
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByText(email)).toBeVisible();
  await shot(page, '08-settings');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);

  // Log back in → straight to the dashboard (already onboarded)
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId('habit-card')).toHaveCount(3);
});

test('pricing shows Pro free during the beta and links to the upgrade', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page.getByText('Free during beta')).toBeVisible();
  await expect(page.locator('[data-cta-id="pricing_free"]')).toHaveAttribute('href', '/signup');
  await expect(page.locator('[data-cta-id="pricing_pro"]')).toHaveAttribute(
    'href',
    '/upgrade?trigger=pricing_page',
  );
  await shot(page, '09-pricing');
});

test('shows a clear error for a taken email and for bad credentials', async ({ page }) => {
  const email = `e2e-dup-${crypto.randomUUID()}@example.com`;
  await page.goto('/signup');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a-long-enough-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.context().clearCookies();
  await setConsentCookie(page.context(), DENIED_CONSENT);
  await page.goto('/signup');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a-long-enough-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('An account with this email already exists.')).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('wrong-password-123');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('Email or password is incorrect')).toBeVisible();
});
