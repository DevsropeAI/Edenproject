import { apiBase } from '@/lib/contractor-source';

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return Response.json({}, { status: 403 });
  let point: { lat?: unknown; lng?: unknown } | null;
  try {
    point = await request.json();
  } catch {
    return Response.json({}, { status: 400 });
  }
  const { lat, lng } = point ?? {};
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) ||
    !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return Response.json({}, { status: 400 });
  }
  try {
    const response = await fetch(`${apiBase()}/public-contractors/location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: Number(lat.toFixed(2)), lng: Number(lng.toFixed(2)) }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      const place = await response.json();
      return Response.json({ city: typeof place.city === 'string' ? place.city : '' });
    }
  } catch { /* The manual city filter remains available. */ }
  return Response.json({}, { status: 503 });
}
