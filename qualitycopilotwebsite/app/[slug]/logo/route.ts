import { fetchContractorRaw } from '@/lib/contractor-source';

// The backend returns the logo as base64 inside the profile; serve it as a real image.
function imageType(bytes: Buffer) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes.toString('hex', 0, 8) === '89504e470d0a1a0a') return 'image/png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const raw = await fetchContractorRaw(slug);
    if (!raw || typeof raw.logo !== 'string' || !raw.logo) return new Response('Not found', { status: 404 });
    const bytes = Buffer.from(raw.logo, 'base64');
    const type = imageType(bytes);
    if (!type) return new Response('Not found', { status: 404 });
    return new Response(new Uint8Array(bytes), {
      headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch {
    return new Response('Logo unavailable', { status: 503 });
  }
}
