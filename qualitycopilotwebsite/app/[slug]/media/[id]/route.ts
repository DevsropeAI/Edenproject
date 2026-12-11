import { apiBase, contractorSlugPattern, mediaIdPattern } from '@/lib/contractor-source';

// Same-origin portfolio images, so the backend URL can stay private to Next.js.
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  if (!contractorSlugPattern.test(slug) || !mediaIdPattern.test(id)) return new Response('Not found', { status: 404 });
  try {
    const response = await fetch(`${apiBase()}/public-contractors/${slug}/media/${id}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) return new Response('Image unavailable', { status: 404 });
    return new Response(response.body, {
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/octet-stream',
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Image unavailable', { status: 503 });
  }
}
