import { cache } from 'react';
import { data } from './data';
import { apiBase } from './contractor-source';
import { inCategory, type BeforeAfterPair, type Project, type ProjectCategory, type ProjectPhoto } from './project-types';

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid project data: expected an object.');
  return value as Record<string, unknown>;
}
function required(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Invalid project data: ${field} is required.`);
  return value;
}
function imageSource(value: unknown): string {
  const src = required(value, 'image URL');
  if (!/^\/(?!\/)/.test(src) && !/^https?:\/\//i.test(src)) throw new Error('Project images must use a local path or an HTTP(S) URL.');
  return src;
}
function photo(value: unknown, fallbackId: string, alt: string): ProjectPhoto {
  if (typeof value === 'string') return { id: fallbackId, src: imageSource(value), alt };
  const p = record(value);
  return { id: typeof p.id === 'string' ? p.id : fallbackId, src: imageSource(p.src), alt: typeof p.alt === 'string' ? p.alt : alt, caption: typeof p.caption === 'string' ? p.caption : undefined };
}

/** Also accepts the prototype's string galleries and single before/after fields. */
export function normalizeProject(value: unknown): Project {
  const p = record(value);
  const id = required(p.id, 'id');
  const title = required(p.title, 'title');
  const gallery = (Array.isArray(p.gallery) ? p.gallery : []).map((item, i) => photo(item, `${id}-photo-${i + 1}`, `${title} — photo ${i + 1}`));
  const image = p.image ? imageSource(p.image) : gallery[0]?.src;
  if (!image) throw new Error(`Project ${id} needs a cover image or gallery photo.`);
  const pairs = Array.isArray(p.comparisons) ? p.comparisons : p.before && p.after ? [{ before: p.before, after: p.after, title: 'Transformation' }] : [];
  const comparisons: BeforeAfterPair[] = pairs.map((item, i) => {
    const pair = record(item);
    return {
      id: typeof pair.id === 'string' ? pair.id : `${id}-pair-${i + 1}`,
      title: typeof pair.title === 'string' ? pair.title : `Transformation ${i + 1}`,
      before: photo(pair.before, `${id}-before-${i}`, `${title} — before`),
      after: photo(pair.after, `${id}-after-${i}`, `${title} — after`),
    };
  });
  return {
    id, title, image, gallery, comparisons,
    category: required(p.category, 'category'), type: required(p.type, 'type'),
    description: typeof p.description === 'string' ? p.description : '',
    location: typeof p.location === 'string' ? p.location : undefined,
    designer: typeof p.designer === 'string' ? p.designer : undefined,
    style: typeof p.style === 'string' ? p.style : undefined,
  };
}

// Runs in server components only. No API credentials or endpoint are sent to browsers.
// Projects and categories come from the admin "Website projects" section via the
// Eden backend (EDEN_API_URL). PROJECTS_API_URL still overrides projects for a custom feed.
// React cache keeps layout, metadata, and page reads consistent within each request.

type Catalog = { projects: Project[]; categories: ProjectCategory[] };

const sampleImage = (slug: string) => data.categories.find(c => c.id === slug)?.image;

function mapCatalog(payload: unknown): Catalog {
  const body = record(payload);
  const rawCategories = Array.isArray(body.categories) ? body.categories.map(record) : [];
  const projects: Project[] = (Array.isArray(body.projects) ? body.projects : []).map(item => {
    const p = record(item);
    const title = required(p.title, 'title');
    const photos = (Array.isArray(p.photos) ? p.photos : []).map(record).filter(photo => /^[a-f0-9-]{36}$/.test(String(photo.id)));
    const gallery: ProjectPhoto[] = photos.map((photo, i) => {
      const photoTitle = typeof photo.title === 'string' ? photo.title : '';
      return {
        id: String(photo.id), src: `/project-photos/${photo.id}`,
        alt: photoTitle || `${title} — photo ${i + 1}`,
        caption: photoTitle || undefined,
        description: typeof photo.description === 'string' && photo.description ? photo.description : undefined,
      };
    });
    const category = required(p.category, 'category');
    const typeSlug = typeof p.typeSlug === 'string' ? p.typeSlug : '';
    return {
      id: required(p.id, 'id'), title, gallery, comparisons: [],
      image: gallery[0]?.src ?? '',
      category, categoryPath: [...new Set([category, typeSlug].filter(Boolean))],
      type: typeof p.type === 'string' && p.type ? p.type : 'Projects',
      description: typeof p.description === 'string' ? p.description : '',
    };
  }).filter(project => project.gallery.length);
  // The original before/after pictures belong to the imported "Kitchen Transformation" project.
  const sampleComparisons = data.projects.find(p => p.id === 'kitchen-renovation')?.comparisons ?? [];
  const kitchen = projects.find(p => p.id === 'kitchen-transformation');
  if (kitchen) kitchen.comparisons = sampleComparisons;
  const categories: ProjectCategory[] = rawCategories.map(c => {
    const id = required(c.slug, 'category slug');
    const parent = typeof c.parentId === 'string' ? rawCategories.find(other => other.id === c.parentId) : undefined;
    const firstPhoto = projects.find(project => inCategory(project, id))?.image;
    return {
      id, name: required(c.name, 'category name'),
      icon: typeof c.icon === 'string' ? c.icon : 'grid',
      parent: parent ? String(parent.slug) : null,
      image: c.hasImage === true ? `/category-images/${c.id}` : firstPhoto || sampleImage(id) || '/images/interior.webp',
      projectCount: Number(c.projectCount) || 0,
    };
  });
  return { projects, categories };
}

export const getCatalog = cache(async (): Promise<Catalog> => {
  const custom = process.env.PROJECTS_API_URL;
  if (custom) {
    const response = await fetch(custom, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Project API returned ${response.status}.`);
    const payload: unknown = await response.json();
    const projects = Array.isArray(payload) ? payload : record(payload).projects;
    if (!Array.isArray(projects)) throw new Error('Project API must return an array or { projects: [] }.');
    const normalized = projects.map(normalizeProject);
    if (new Set(normalized.map(p => p.id)).size !== normalized.length) throw new Error('Project IDs must be unique.');
    return { projects: normalized, categories: data.categories.map(c => ({ ...c, parent: null })) };
  }
  try {
    const response = await fetch(`${apiBase()}/website-projects`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Website projects API returned ${response.status}.`);
    return mapCatalog(await response.json());
  } catch (error) {
    // Keep the rest of the site usable if the backend is down; pages show empty states.
    console.error('[projects] Could not load website projects:', error instanceof Error ? error.message : error);
    return { projects: [], categories: [] };
  }
});

export const getProjects = cache(async (): Promise<Project[]> => (await getCatalog()).projects);
export const getCategories = cache(async (): Promise<ProjectCategory[]> => (await getCatalog()).categories);
