import { cache } from 'react';
import { data } from './data';
import type { BeforeAfterPair, Project, ProjectPhoto } from './project-types';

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
// React cache keeps layout, metadata, and page reads consistent within each request.
export const getProjects = cache(async (): Promise<Project[]> => {
  const endpoint = process.env.PROJECTS_API_URL;
  if (!endpoint) return data.projects;
  const response = await fetch(endpoint, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Project API returned ${response.status}.`);
  const payload: unknown = await response.json();
  const projects = Array.isArray(payload) ? payload : record(payload).projects;
  if (!Array.isArray(projects)) throw new Error('Project API must return an array or { projects: [] }.');
  const normalized = projects.map(normalizeProject);
  if (new Set(normalized.map(p => p.id)).size !== normalized.length) throw new Error('Project IDs must be unique.');
  return normalized;
});
