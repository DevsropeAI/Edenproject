import { cache } from 'react';
import { permanentRedirect } from 'next/navigation';

// Server-only reads of published contractor profiles from the Eden backend.
// The backend URL never reaches the browser; images go through same-origin routes.

export type ContractorProject = {
  id: string; name: string; tags: string[]; cover: string | null;
  images: string[]; videos: string[]; youtubeIds: string[]; driveVideoUrls: string[]; photoTitles: Record<string, string>;
};
export type ContractorVideo = { id: string; title: string; url: string; file: string | null; thumbnail: string | null };
export type ContractorIdeabook = { id: string; name: string; cover: string | null; images: string[]; imageCount: number };
export type ContractorListCategory = { id: string; name: string; projectIds: string[]; featuredKeys: string[] };
export type ContractorProfile = {
  slug: string;
  businessName: string;
  businessCategory: string;
  mainServices: string[];
  serviceIds: string[];
  about: string;
  phone: string;
  address: string;
  website: string;
  socialLinks: { label: string; url: string }[];
  hasLogo: boolean;
  coverMode: 'photo' | 'slider';
  coverImages: string[];
  projects: ContractorProject[];
  listCategories: ContractorListCategory[];
  videos: ContractorVideo[];
  mainVideoId: string | null;
  services: string[];
  areas: string[];
  awards: { id: string; name: string; image: string | null }[];
  credentials: { name: string; badge: string | null }[];
  reviews: { id: string; reviewerName: string; rating: number | null; message: string; businessReply: string; createdAt: string; likeCount: number }[];
  ideabooks: ContractorIdeabook[];
  stats: { totalProjects: number; totalVideos: number; totalIdeabooks: number; totalFollowers: number };
};

export const contractorSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const mediaIdPattern = /^[a-f0-9-]{36}$/;

export function apiBase() {
  return (process.env.EDEN_API_URL || 'http://127.0.0.1:3001/api').replace(/\/$/, '');
}

/** Raw backend payload, including the base64 logo. Null when unpublished or missing. */
export const fetchContractorRaw = cache(async (slug: string): Promise<Record<string, unknown> | null> => {
  if (slug.length > 160 || !contractorSlugPattern.test(slug)) return null;
  const response = await fetch(`${apiBase()}/public-contractors/${slug}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Contractor API returned ${response.status}.`);
  return response.json();
});

type Raw = Record<string, unknown> | null | undefined;
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const list = (value: unknown): Raw[] => (Array.isArray(value) ? value : []);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
const ids = (value: unknown) => strings(value).filter(id => mediaIdPattern.test(id));
const id = (value: unknown) => (typeof value === 'string' && mediaIdPattern.test(value) ? value : null);
const count = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const titles = (value: unknown): Record<string, string> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .filter(([key, title]) => mediaIdPattern.test(key) && typeof title === 'string' && title.trim()));
};

export async function getContractor(slug: string): Promise<ContractorProfile | null> {
  const raw = await fetchContractorRaw(slug);
  if (!raw) return null;
  const stats = (raw.stats ?? {}) as Record<string, unknown>;
  return {
    slug: text(raw.slug) || slug,
    businessName: text(raw.businessName) || 'Contractor',
    businessCategory: text(raw.businessCategory),
    mainServices: strings(raw.mainServices),
    serviceIds: strings(raw.serviceIds),
    about: text(raw.about),
    phone: text(raw.phone),
    address: text(raw.address),
    website: text(raw.website),
    socialLinks: list(raw.socialLinks).map(item => ({ label: text(item?.label), url: text(item?.url) })).filter(item => item.url),
    hasLogo: typeof raw.logo === 'string' && raw.logo.length > 0,
    coverMode: raw.coverMode === 'slider' ? 'slider' : 'photo',
    coverImages: ids(raw.coverImages),
    listCategories: list(raw.listCategories).map(item => ({
      id: text(item?.id), name: text(item?.name), projectIds: ids(item?.projectIds), featuredKeys: strings(item?.featuredKeys),
    })).filter(item => mediaIdPattern.test(item.id) && item.name),
    projects: list(raw.projects).map(item => ({
      id: text(item?.id), name: text(item?.name), tags: strings(item?.tags), cover: id(item?.cover), images: ids(item?.images), videos: ids(item?.videos),
      photoTitles: titles(item?.photoTitles),
      youtubeIds: strings(item?.youtubeIds).filter(id => /^[A-Za-z0-9_-]{11}$/.test(id)),
      driveVideoUrls: strings(item?.driveVideoUrls),
    })),
    mainVideoId: id(raw.mainVideoId),
    videos: list(raw.videos).map(item => ({
      id: text(item?.id), title: text(item?.title), url: text(item?.url), file: id(item?.file), thumbnail: id(item?.thumbnail),
    })),
    services: strings(raw.services),
    areas: strings(raw.areas),
    awards: list(raw.awards).map(item => ({ id: text(item?.id), name: text(item?.name), image: id(item?.image) })).filter(item => item.id && item.name),
    credentials: list(raw.credentials).map(item => ({ name: text(item?.name), badge: id(item?.badge) })),
    reviews: list(raw.reviews).map(item => {
      const rating = count(item?.rating);
      return {
        id: text(item?.id), reviewerName: text(item?.reviewerName), message: text(item?.message),
        rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
        businessReply: text(item?.businessReply),
        createdAt: text(item?.createdAt),
        likeCount: count(item?.likeCount),
      };
    }).filter(item => item.id && item.reviewerName && item.message),
    ideabooks: list(raw.ideabooks).map(item => ({
      id: text(item?.id), name: text(item?.name), cover: id(item?.cover), images: ids(item?.images), imageCount: count(item?.imageCount),
    })),
    stats: {
      totalProjects: count(stats.totalProjects), totalVideos: count(stats.totalVideos),
      totalIdeabooks: count(stats.totalIdeabooks), totalFollowers: count(stats.totalFollowers),
    },
  };
}

export const mediaUrl = (slug: string, id: string) => `/${slug}/media/${id}`;
export type ContractorQuery = Promise<Record<string, string | string[] | undefined>>;

export async function redirectContractorSlug(requested: string, canonical: string, path: string, searchParams: ContractorQuery) {
  if (requested === canonical) return;
  const query = new URLSearchParams();
  for (const [key, values] of Object.entries(await searchParams)) {
    for (const value of Array.isArray(values) ? values : values === undefined ? [] : [values]) query.append(key, value);
  }
  permanentRedirect(`/${encodeURIComponent(canonical)}${path}${query.size ? `?${query}` : ''}`);
}
export const contractorProjectUrl = (slug: string, id: string) => `/${slug}/projects/${encodeURIComponent(id)}`;
export const contractorIdeabookUrl = (slug: string, id: string) => `/${slug}/ideabooks/${encodeURIComponent(id)}`;

export function projectPhotoIds(project: ContractorProject) {
  return [...new Set(project.cover ? [project.cover, ...project.images] : project.images)];
}
