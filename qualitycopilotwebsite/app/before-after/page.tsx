import { getProjects } from '@/lib/project-source';
import { TransformationSlider } from '@/components/projects';
import { PageHead } from '@/components/shared';
export const metadata = { title: 'Before & After' };
export default async function BeforeAfter() {
  const projects = await getProjects();
  return <><PageHead title="Before & After" description="Explore renovation transformations using interactive comparisons." /><TransformationSlider projects={projects} /><p className="notice">Illustrative previews, not verified completed renovations.</p></>;
}
