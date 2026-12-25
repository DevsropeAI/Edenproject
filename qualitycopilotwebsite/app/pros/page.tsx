import { MobilePros } from '@/components/mobile-pros';
import { getDirectory, getServices, param, servicePreviewImage } from '@/lib/discovery';
import { mediaUrl } from '@/lib/contractor-source';

export const metadata = { title: 'Find local pros' };

export default async function Pros({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const service = param(params.service);
  const area = param(params.area);
  const results = Boolean(service) || param(params.view) === 'results';
  const [catalogue, directory] = await Promise.all([getServices(), results ? getDirectory() : null]);
  const projects = new Map<string, { name: string; image: string; tags: string[] }[]>();
  for (const project of directory?.projects ?? []) {
    const rows = projects.get(project.slug) ?? [];
    rows.push({ name: project.name, image: mediaUrl(project.slug, project.image), tags: project.tags });
    projects.set(project.slug, rows);
  }
  const professionals = directory?.professionals.map(pro => ({
    ...pro,
    cover: pro.cover ? mediaUrl(pro.slug, pro.cover) : undefined,
    projects: projects.get(pro.slug) ?? [],
  })) ?? null;
  const services = catalogue?.map(item => ({ ...item, imageUrl: servicePreviewImage(item) ?? undefined })) ?? null;
  return <MobilePros key={`${results}:${service}:${area}`} services={services} professionals={professionals} results={results} initialService={service} initialArea={area} />;
}
