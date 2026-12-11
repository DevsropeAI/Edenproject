import { apiBase, mediaIdPattern } from '@/lib/contractor-source';

// Same-origin website project images, so the backend URL stays private to Next.js.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!mediaIdPattern.test(id)) return new Response('Not found', { status: 404 });
  try {
    const response = await fetch(`${apiBase()}/website-projects/category-image/${id}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) return new Response('Image unavailable', { status: 404 });
    return new Response(response.body, {
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/octet-stream',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Image unavailable', { status: 503 });
  }
}
