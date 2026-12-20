import { apiBase } from '@/lib/contractor-source';

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^[a-f0-9]{64}\.(jpg|png|webp)$/.test(file)) return new Response(null, { status: 404 });
  try {
    const upstream = await fetch(`${apiBase()}/service-images/${file}`, { signal: AbortSignal.timeout(6000) });
    if (!upstream.ok || !upstream.body) return new Response(null, { status: upstream.status === 404 ? 404 : 502 });
    return new Response(upstream.body, {
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
