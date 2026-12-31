import type { Metadata, Viewport } from 'next';
import { SiteShell } from '@/components/site-shell';
import { getCatalog } from '@/lib/project-source';
import './globals.css';
import './discovery.css';
import './mobile-home.css';
import './market-home.css';
import { siteOrigin,searchIndexingEnabled } from '@/lib/service-seo';

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  robots: searchIndexingEnabled()?{index:true,follow:true}:{index:false,follow:true,noimageindex:true},
  title: { default: 'QualityCopilot — Home services, ideas and professionals', template: '%s | QualityCopilot' },
  description: 'Explore real home projects, find professionals and request the services you need.',
};
export const viewport: Viewport = { themeColor: '#203b16' };
// Projects and navigation can change through the backend without a rebuild.
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { projects, categories } = await getCatalog();
  return <html lang="en" data-scroll-behavior="smooth"><body><SiteShell projects={projects} categories={categories.map(({ id, name, parent }) => ({ id, name, parent }))}>{children}</SiteShell></body></html>;
}
