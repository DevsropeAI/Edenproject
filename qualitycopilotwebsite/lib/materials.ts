import { cache } from 'react';
import { apiBase } from './contractor-source';

export type Material = {
  id: string; name: string; brand: string; category: string; description: string;
  unit: string; priceCents: number; imageUrl: string; slug: string; supplier: string;
};
const cad = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
export const materialPrice = (cents: number) => cad.format(cents / 100);
export const materialImage = (item: Material) =>
  /^\/api\/service-images\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(item.imageUrl) ? item.imageUrl.slice(4) : '';

export const getMaterials = cache(async (supplier = ''): Promise<Material[] | null> => {
  try {
    const suffix = supplier ? '?' + new URLSearchParams({ supplier }) : '';
    const response = await fetch(apiBase() + '/materials' + suffix, {
      cache: 'no-store', signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const { materials } = await response.json();
    return Array.isArray(materials) ? materials : null;
  } catch { return null; }
});

export const getMaterial = cache(async (id: string): Promise<Material | null> => {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) return null;
  const response = await fetch(apiBase() + '/materials/' + id, {
    cache: 'no-store', signal: AbortSignal.timeout(6000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('The materials catalogue could not load.');
  return response.json();
});
