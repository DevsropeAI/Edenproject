'use server';

import { apiBase } from '@/lib/contractor-source';

export async function submitMaterialOrder(material: string, id: string, priceCents: number, form: FormData) {
  if (!/^[a-f0-9-]{36}$/.test(material) || !/^[a-f0-9-]{36}$/.test(id) || form.get('website')) {
    return { error: 'Could not submit this order. Reload the page and try again.' };
  }
  const contact = Object.fromEntries(['name','email','phone','destination','notes'].map(key => [key, form.get(key)]));
  try {
    const response = await fetch(`${apiBase()}/materials/${material}/order`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ ...contact, id, priceCents, quantity: Number(form.get('quantity')) }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await response.json();
    if (response.ok && data.id === id) return { id };
    return { error: data.message || 'The order could not be submitted. Try again.' };
  } catch {
    return { error: 'The order could not be confirmed. Try submitting again.' };
  }
}
