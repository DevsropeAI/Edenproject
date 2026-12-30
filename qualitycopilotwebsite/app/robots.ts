import type {MetadataRoute} from 'next';
import {absoluteUrl,sitemapEnabled} from '@/lib/service-seo';
export const dynamic='force-dynamic';
export default function robots():MetadataRoute.Robots{return {rules:{userAgent:'*',allow:'/',disallow:['/api/']},...(sitemapEnabled()?{sitemap:absoluteUrl('/sitemap.xml')}:{})};}
