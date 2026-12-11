import type { Metadata, Viewport } from 'next';
import { SiteShell } from '@/components/site-shell';
import { getProjects } from '@/lib/project-source';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'HomeDesignHub — Design, build, grow', template: '%s | HomeDesignHub' },
  description: 'Explore home design projects, connect with professionals, and discover practical training and franchise opportunities.',
};
export const viewport: Viewport = { themeColor: '#203b16' };
// Projects and navigation can change through the backend without a rebuild.
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const projects = await getProjects();
  return <html lang="en" data-scroll-behavior="smooth"><body><SiteShell projects={projects}>{children}</SiteShell></body></html>;
}
