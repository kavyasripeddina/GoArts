// GoArts AI - The main pages open for every kind of account, and a booking works from request to payment
import { test as base, expect } from '@playwright/test';

const PASSWORD = 'Browser_Test#2027$';
const CUSTOMER = 'priya@example.com';
const ARTIST = 'arjun@example.com';
const ADMIN = 'admin@goarts.ai';

// Every test fails if a page crashes or the API answers with a server error
const test = base.extend({
  problems: [async ({ context }, use) => {
    const problems = [];
    context.on('weberror', (e) => problems.push(`Page error: ${e.error().message}`));
    context.on('response', (r) => { if (r.status() >= 500) problems.push(`${r.status()} from ${r.url()}`); });
    // Fonts and photos from other sites must not decide whether a test passes
    await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
    await use(problems);
    expect(problems).toEqual([]);
  }, { auto: true }],
});

async function signIn(page, email) {
  await page.goto('/login');
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByPlaceholder('Your password').fill(PASSWORD);
  await page.getByPlaceholder('Your password').press('Enter');
  await expect(page).not.toHaveURL(/login/);
}

async function opens(page, path) {
  await page.goto(path);
  await expect(page, `${path} sent the person somewhere else`).toHaveURL((url) => url.pathname + url.search === path);
  await expect(page.locator('h1, h2').first(), `${path} has no heading`).toBeVisible();
  await page.waitForLoadState('networkidle');
}

test('a visitor can open every public page', async ({ page }) => {
  for (const path of ['/', '/artists', '/events', '/leaderboard', '/how-it-works', '/highlights', '/ai-planner', '/login', '/register']) {
    await opens(page, path);
  }
});

test('a visitor is sent to sign in before opening a dashboard', async ({ page }) => {
  for (const path of ['/dashboard', '/artist/dashboard', '/admin']) {
    await page.goto(path);
    await expect(page).toHaveURL(/login/);
  }
});

test('a wrong password does not sign anyone in', async ({ page }) => {
  await page.goto('/login');
  await page.getByPlaceholder('you@example.com').fill(CUSTOMER);
  await page.getByPlaceholder('Your password').fill('not-the-password');
  await page.getByPlaceholder('Your password').press('Enter');
  await expect(page.getByText(/invalid|incorrect|wrong/i).first()).toBeVisible();
  await expect(page).toHaveURL(/login/);
});

const SECTIONS = {
  [CUSTOMER]: ['/dashboard', ['bookings', 'favorites', 'posts', 'notifications', 'profile', 'support']],
  [ARTIST]: ['/artist/dashboard', ['bookings', 'analytics', 'posts', 'notifications', 'profile', 'availability', 'settings', 'support']],
  [ADMIN]: ['/admin', ['verifications', 'customer-kyc', 'memberships', 'artists', 'bookings', 'gigs', 'customers', 'posts', 'support', 'logs', 'profile']],
};
for (const [email, [home, tabs]] of Object.entries(SECTIONS)) {
  test(`every section of ${home} opens`, async ({ page }) => {
    await signIn(page, email);
    await expect(page).toHaveURL(new RegExp(`${home}$`));
    for (const tab of tabs) await opens(page, `${home}?tab=${tab}`);
  });
}

test('a booking goes from request to paid and confirmed', async ({ page, browser, request, baseURL }) => {
  const { artists } = await (await request.get('/api/artists?limit=100')).json();
  const artist = artists.find((a) => a.displayName.startsWith('Arjun'));
  expect(artist, 'the demo artist is listed').toBeTruthy();

  await test.step('the customer asks for a booking', async () => {
    await signIn(page, CUSTOMER);
    await page.goto(`/artists/${artist.id}`);
    await page.getByRole('button', { name: 'Request booking' }).first().click();
    const form = page.locator('.modal');
    await form.locator('select').first().selectOption('Wedding');
    await form.locator('input[type=date]').fill(`${new Date().getFullYear() + 1}-11-21`);
    await form.locator('select').nth(1).selectOption('Hyderabad');
    await form.getByPlaceholder('e.g. 50000').fill('91000');
    await form.getByRole('button', { name: /Next/ }).click();
    await form.getByRole('button', { name: 'Send Request' }).click();
    await expect(page.getByText('Booking request sent successfully!')).toBeVisible();
  });

  await test.step('the artist accepts it', async () => {
    const theirs = await browser.newContext({ baseURL });
    const other = await theirs.newPage();
    await signIn(other, ARTIST);
    await other.goto('/artist/dashboard?tab=bookings');
    const card = other.locator('article.bk').filter({ hasText: '91,000' });
    await card.getByRole('button', { name: /Accept for/ }).click();
    await expect(card.getByRole('button', { name: /Accept for/ })).toHaveCount(0);
    await theirs.close();
  });

  await test.step('the customer pays the advance', async () => {
    await page.goto('/dashboard?tab=bookings');
    const card = page.locator('article.bk').filter({ hasText: '91,000' });
    await card.getByRole('button', { name: /Pay advance/ }).click();
    await page.locator('.modal').getByRole('button', { name: /^Pay ₹/ }).click();
    await expect(page.getByText(/payment done/i).first()).toBeVisible();
    await page.goto('/dashboard?tab=bookings');
    await expect(card.getByText('Confirmed', { exact: true }).first()).toBeVisible();
    await expect(card.getByRole('button', { name: /Pay advance/ })).toHaveCount(0);
  });
});
