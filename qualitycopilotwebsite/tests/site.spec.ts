import { expect, test } from '@playwright/test';

test('all routes render, unknown records return 404, and images load', async ({ page, request }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const routes = [
    '/', '/categories', '/projects', '/before-after', '/training', '/franchise', '/professionals', '/signin', '/join', '/apply/training', '/apply/franchise',
    ...['kitchens', 'bathrooms', 'living-rooms', 'bedrooms', 'outdoor', 'renovation', 'interiors', 'exteriors'].map(slug => `/categories/${slug}`),
    ...['modern-home', 'organic-kitchen', 'garden-retreat', 'spa-bath', 'calm-bedroom', 'warm-living', 'kitchen-renovation', 'natural-dining'].map(slug => `/projects/${slug}`),
    ...['design', 'renovation', 'business'].map(slug => `/training/${slug}`),
  ];
  for (const route of routes) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
    await expect(page.locator('h1'), route).toBeVisible();
    for (const image of await page.locator('main img').evaluateAll(images => images.map(image => (image as HTMLImageElement).src))) {
      expect((await request.get(image)).status(), image).toBe(200);
    }
  }
  for (const route of ['/missing', '/projects/missing', '/categories/missing', '/training/missing', '/apply/missing']) {
    expect((await request.get(route)).status(), route).toBe(404);
  }
  expect(errors).toEqual([]);
});

test('search, filters, navigation and persistent favorites', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Interior', exact: true }).click();
  await expect(page.locator('#featured .project-grid .project-card')).toHaveCount(4);
  await page.getByRole('button', { name: 'Commercial', exact: true }).click();
  await expect(page.getByText('No matching projects')).toBeVisible();
  const search = page.locator('.hero-search');
  await search.getByRole('textbox').fill('kitchen');
  await search.getByRole('combobox').selectOption('kitchens');
  await search.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/projects\?q=kitchen&category=kitchens/);
  await expect(page.locator('.project-grid .project-card')).toHaveCount(1);
  const save = page.locator('.project-grid').getByRole('button', { name: 'Save project' });
  await save.click();
  await expect(page.locator('.project-grid button.heart')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('.project-grid button.heart')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.project-grid a').click();
  await expect(page).toHaveURL(/\/projects\/organic-kitchen\?photo=1$/);
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toHaveAttribute('aria-pressed', 'true');
});

test('hero, modal, comparison, gallery, carousel and demo forms', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Next hero slide' }).click();
  await expect(page.locator('.hero-card strong')).toContainText('Residential Design');
  await expect(page.locator('.counter')).toHaveText('02 / 03');
  await page.getByRole('button', { name: 'Previous hero slide' }).click();
  await expect(page.locator('.counter')).toHaveText('01 / 03');
  await page.getByRole('button', { name: 'Watch How It Works' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  const comparison = page.getByRole('slider', { name: 'Before and after comparison' });
  await comparison.fill('75');
  await expect(page.locator('.compare')).toHaveAttribute('style', /75%/);
  await page.getByRole('button', { name: 'Next projects', exact: true }).click();
  await expect.poll(() => page.locator('.slider').evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  await page.goto('/projects/modern-home');
  await page.getByRole('button', { name: 'Photo 1', exact: true }).click();
  await expect(page.locator('.detail-image')).toHaveAttribute('src', '/images/modern-home.webp');
  await page.goto('/join');
  await page.getByLabel('Full name').fill('Demo User');
  await page.getByLabel('Email address').fill('demo@example.com');
  await page.getByLabel('Password').fill('example-password');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('status')).toHaveText('Preview only — connect your backend to submit.');
});

test('mobile navigation and responsive page width', async ({ page }) => {
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle menu' }).click();
  await expect(page.getByRole('button', { name: 'Toggle menu' })).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('navigation').getByRole('link', { name: 'Training' }).click();
  await expect(page).toHaveURL('/training');
  await expect(page.getByRole('button', { name: 'Toggle menu' })).toHaveAttribute('aria-expanded', 'false');
});
