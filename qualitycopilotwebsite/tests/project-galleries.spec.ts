import { expect, test } from '@playwright/test';
import { getProjects, normalizeProject } from '../lib/project-source';
import { projectPhotos } from '../lib/project-types';

test('backend records accept zero, one, many photos and legacy comparisons', () => {
  const base = { id: 'api-project', title: 'API Project', type: 'Residential', category: 'exteriors', image: '/images/modern-home.webp' };
  expect(normalizeProject(base).gallery).toEqual([]);
  expect(projectPhotos(normalizeProject(base))[0].src).toBe(base.image);
  const many = normalizeProject({ ...base, gallery: Array.from({ length: 12 }, (_, i) => ({ id: String(i), src: '/images/living.webp', caption: `Room ${i}` })), comparisons: Array.from({ length: 5 }, (_, i) => ({ id: String(i), before: '/images/kitchen-before.webp', after: '/images/kitchen-after.webp' })) });
  expect(many.gallery).toHaveLength(12);
  expect(many.comparisons).toHaveLength(5);
  const legacy = normalizeProject({ ...base, gallery: ['/images/living.webp'], before: '/images/kitchen-before.webp', after: '/images/kitchen-after.webp' });
  expect(legacy.gallery[0].src).toBe('/images/living.webp');
  expect(legacy.comparisons[0].before.src).toBe('/images/kitchen-before.webp');
  expect(normalizeProject({ ...base, image: undefined, gallery: ['/images/living.webp'] }).image).toBe('/images/living.webp');
  expect(() => normalizeProject({ ...base, comparisons: [{ before: '/images/living.webp' }] })).toThrow();
  expect(() => normalizeProject({ ...base, image: 'javascript:alert(1)' })).toThrow();
});

test('configured API supplies projects and handles empty or invalid responses', async () => {
  const endpoint = process.env.PROJECTS_API_URL;
  const originalFetch = global.fetch;
  process.env.PROJECTS_API_URL = 'https://backend.example/projects';
  let payload: unknown = { projects: [{ id: 'from-api', title: 'Published backend project', category: 'exteriors', type: 'Residential', gallery: ['/images/modern-home.webp', '/images/living.webp'] }] };
  global.fetch = async (input, options) => {
    expect(input).toBe('https://backend.example/projects');
    expect(options?.cache).toBe('no-store');
    return new Response(JSON.stringify(payload), { status: 200 });
  };
  try {
    const projects = await getProjects();
    expect(projects[0].id).toBe('from-api');
    expect(projects[0].gallery).toHaveLength(2);
    payload = [];
    expect(await getProjects()).toEqual([]);
    payload = { projects: [{ id: 'broken' }] };
    await expect(getProjects()).rejects.toThrow();
    global.fetch = async () => new Response('Unavailable', { status: 503 });
    await expect(getProjects()).rejects.toThrow('503');
  } finally {
    global.fetch = originalFetch;
    if (endpoint === undefined) delete process.env.PROJECTS_API_URL;
    else process.env.PROJECTS_API_URL = endpoint;
  }
});

test('project cards change photos and open the selected photo on the detail page', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('#featured .bento').getByRole('article', { name: 'Modern Family Home', exact: true });
  await card.hover();
  await card.getByRole('button', { name: 'Next photo of Modern Family Home' }).click();
  await expect(card.locator('.photo-count')).toHaveText('2/6');
  await expect(card.locator('img')).toHaveAttribute('src', '/images/living.webp');
  await card.getByRole('link').click();
  await expect(page).toHaveURL(/modern-home\?photo=2$/);
  await expect(page.locator('.detail-image')).toHaveAttribute('src', '/images/living.webp');
  await page.getByRole('button', { name: 'Next photo', exact: true }).click();
  await expect(page.locator('.detail-image')).toHaveAttribute('src', '/images/bedroom.webp');
  await page.getByRole('button', { name: 'Photo 1', exact: true }).click();
  await expect(page.locator('.detail-image')).toHaveAttribute('src', '/images/modern-home.webp');
  await page.getByRole('button', { name: /See All 6 Photos/ }).click();
  const viewer = page.getByRole('dialog', { name: 'Modern Family Home photo viewer' });
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('.gallery-thumb')).toHaveCount(6);
  await viewer.getByRole('button', { name: 'Photo 6', exact: true }).click();
  await expect(viewer.locator('.lightbox-image')).toHaveAttribute('src', '/images/garden.webp');
  await viewer.locator('.gallery-stage').focus();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.photo-count')).toHaveText('1 / 6');
  await page.keyboard.press('Escape');
  await expect(viewer).not.toBeVisible();
});

test('Projects mega menu works on hover, keyboard and mobile tap', async ({ page }) => {
  await page.goto('/');
  const dropdown = page.locator('#projects-dropdown');
  await page.locator('.projects-nav-trigger').hover();
  await expect(dropdown).toBeVisible();
  await expect(dropdown.getByRole('link', { name: 'Modern Family Home', exact: true })).toBeVisible();
  await page.mouse.move(0, 800);
  await expect(dropdown).not.toBeVisible();
  await page.getByRole('button', { name: 'Browse projects' }).focus();
  await page.keyboard.press('Enter');
  await expect(dropdown).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dropdown).not.toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle menu' }).click();
  await page.getByRole('button', { name: 'Browse projects' }).click();
  await expect(dropdown).toBeVisible();
  await dropdown.getByRole('link', { name: 'Garden Retreat', exact: true }).click();
  await expect(page).toHaveURL('/projects/garden-retreat');
  await expect(page.getByRole('button', { name: 'Toggle menu' })).toHaveAttribute('aria-expanded', 'false');
});

test('featured projects paginate and multiple comparisons work on home and detail', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Next featured projects' }).click();
  await expect(page.locator('#featured .project-grid .project-card')).toHaveCount(3);
  await expect(page.locator('.collection-controls')).toContainText('2 of 2');
  await page.getByRole('button', { name: 'Previous featured projects' }).click();
  await expect(page.locator('#featured .bento .project-card')).toHaveCount(5);
  for (const route of ['/', '/before-after', '/projects/kitchen-renovation']) {
    await page.goto(route);
    const slider = page.getByRole('region', { name: 'Before and after transformations' });
    await slider.getByRole('slider').fill('80');
    await expect(slider.locator('.compare')).toHaveAttribute('style', /80%/);
    await slider.getByRole('button', { name: 'Next transformation' }).click();
    await expect(slider.locator('h3')).toHaveText('Kitchen materials concept');
    await expect(slider.locator('.compare')).toHaveAttribute('style', /50%/);
    await expect(slider.locator('.compare > img').first()).toHaveAttribute('src', '/images/kitchen.webp');
    await slider.getByRole('button', { name: 'Previous transformation' }).click();
    await expect(slider.locator('h3')).toHaveText('Kitchen renovation concept');
  }
});

test('single photo has no carousel arrows and mobile galleries stay within the viewport', async ({ page }) => {
  await page.goto('/projects/spa-bath');
  await expect(page.locator('.project-gallery .photo-arrow')).toHaveCount(0);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/projects/modern-home');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('button', { name: 'View photos fullscreen' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
  }
});
