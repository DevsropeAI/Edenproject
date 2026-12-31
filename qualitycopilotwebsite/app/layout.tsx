import type { Metadata, Viewport } from 'next';
import { SiteShell } from '@/components/site-shell';
import { getCatalog } from '@/lib/project-source';
import './globals.css';
import './discovery.css';
import './mobile-home.css';
import './market-home.css';
import './website-flyers.css';
import { siteOrigin,searchIndexingEnabled } from '@/lib/service-seo';
import {getSiteAssets,siteAssetUrl} from '@/lib/site-assets';

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  icons:{icon:'/brand/quality-materials-mark.svg',apple:'/apple-icon.png'},
  robots: searchIndexingEnabled()?{index:true,follow:true}:{index:false,follow:true,noimageindex:true},
  title: { default: 'Quality Materials — Home services, ideas and professionals', template: '%s | Quality Materials' },
  description: 'Explore real home projects, find professionals and request the services you need.',
};
export const viewport: Viewport = { themeColor: '#203b16' };
// Projects and navigation can change through the backend without a rebuild.
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { projects, categories } = await getCatalog();
  const {logo}=await getSiteAssets();
  return <html lang="en" data-scroll-behavior="smooth"><body><SiteShell logoUrl={logo?siteAssetUrl(logo.id):undefined} projects={projects} categories={categories.map(({ id, name, parent }) => ({ id, name, parent }))}>{children}</SiteShell></body></html>;
}
