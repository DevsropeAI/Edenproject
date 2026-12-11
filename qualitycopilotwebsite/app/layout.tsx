import type { Metadata, Viewport } from 'next';
import { SiteShell } from '@/components/site-shell';
import { getCatalog } from '@/lib/project-source';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'QualityCopilot — Design, build, train, franchise', template: '%s | QualityCopilot' },
  description: 'Explore home design projects, connect with professionals, and discover practical training and franchise opportunities.',
};
export const viewport: Viewport = { themeColor: '#203b16' };
// Projects and navigation can change through the backend without a rebuild.
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { projects, categories } = await getCatalog();
  return <html lang="en" data-scroll-behavior="smooth"><body><SiteShell projects={projects} categories={categories.map(({ id, name, parent }) => ({ id, name, parent }))}>{children}</SiteShell></body></html>;
}
