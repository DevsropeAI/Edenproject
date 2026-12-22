import { SearchBox } from '@/components/discovery';
import { IdeaGrid } from '@/components/idea-grid';
import { PageHead } from '@/components/shared';
import { getIdeas, matches, param } from '@/lib/discovery';

export const metadata = { title: 'Explore ideas' };
export default async function Ideas({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [params, ideas] = await Promise.all([searchParams, getIdeas()]);
  const query = param(params.q);
  return <div className="discovery compact-discovery">
    <PageHead title="Explore ideas" description="Browse real projects and save the ideas you want to come back to." />
    <SearchBox action="/ideas" label="Search project ideas" query={query} />
    <div className="discovery-section"><IdeaGrid ideas={ideas.filter(idea => matches(query, idea.title, idea.professional?.name ?? '', ...idea.topics))} /></div>
  </div>;
}
