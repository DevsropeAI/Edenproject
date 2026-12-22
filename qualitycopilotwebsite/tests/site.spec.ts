import { expect, test } from '@playwright/test';

test('all routes render, unknown records return 404, and images load', async ({ page, request }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const routes = [
    '/', '/categories', '/projects', '/before-after', '/training', '/franchise', '/professionals', '/services', '/ideas', '/saved', '/search', '/join', '/apply/training', '/apply/franchise',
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
  await page.getByRole('searchbox').fill('kitchen');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=kitchen$/);
  await expect(page.getByRole('heading', { name: 'Results for “kitchen”' })).toBeVisible();
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Interior', exact: true }).click();
  await expect(page.locator('.project-grid .project-card').first()).toBeVisible();
  await page.goto('/projects?q=zzz-no-match');
  await expect(page.getByText('No matching projects')).toBeVisible();
  await page.goto('/projects?category=kitchens');
  const search = page.locator('.search-field');
  await search.getByRole('textbox').fill('kitchen');
  await search.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/projects\?q=kitchen&category=kitchens/);
  await expect(page.locator('.project-grid .project-card')).toHaveCount(1);
  const save = page.locator('.project-grid').getByRole('button', { name: 'Save project' });
  await save.click();
  await expect(page.locator('.project-grid button.heart')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/saved');
  await expect(page.getByRole('heading', { name: 'Organic Modern Kitchen' })).toBeVisible();
  await page.goto('/projects?q=kitchen&category=kitchens');
  await page.reload();
  await expect(page.locator('.project-grid button.heart')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.project-grid a').click();
  await expect(page).toHaveURL(/\/projects\/organic-kitchen\?photo=1$/);
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toHaveAttribute('aria-pressed', 'true');
});

test('comparison, gallery and demo forms', async ({ page }) => {
  await page.goto('/');
  const comparison = page.getByRole('slider', { name: 'Before and after comparison' });
  await comparison.fill('75');
  await expect(page.locator('.compare')).toHaveAttribute('style', /75%/);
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
    const shortcuts = page.getByRole('navigation', { name: 'Explore QualityCopilot' });
    const header = page.getByRole('banner');
    if (width < 1000) {
      await expect(header.getByRole('link', { name: 'Saved', exact: true })).toBeHidden();
      await expect(header.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
      expect((await header.boundingBox())!.height).toBeLessThan(50);
      await expect(shortcuts.getByRole('link', { name: 'Ideas' })).toHaveAttribute('href', '/ideas');
      await expect(shortcuts.getByRole('link', { name: 'Shop' })).toHaveAttribute('href', '/services');
      await expect(shortcuts.getByRole('link', { name: 'Pros' })).toBeVisible();
      await expect(shortcuts.getByRole('link')).toHaveText(['Ideas', 'Pros', 'Shop']);
      await expect(page.getByRole('heading', { name: 'Find services' })).toBeVisible();
      await expect(page.locator('.discovery-hero')).toBeHidden();
      const services = await page.getByRole('heading', { name: 'Find services' }).boundingBox();
      const portfolios = await page.getByRole('heading', { name: 'Explore ideas' }).boundingBox();
      expect(services!.y).toBeLessThan(portfolios!.y);
    } else {
      await expect(header.getByRole('link', { name: 'Saved', exact: true })).toBeVisible();
      await expect(shortcuts).toBeHidden();
      await expect(page.locator('.discovery-hero').getByRole('searchbox')).toBeVisible();
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle menu' }).click();
  await expect(page.getByRole('button', { name: 'Toggle menu' })).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('navigation').getByRole('link', { name: 'Training' }).click();
  await expect(page).toHaveURL('/training');
  await expect(page.getByRole('button', { name: 'Toggle menu' })).toHaveAttribute('aria-expanded', 'false');
});
