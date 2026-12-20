import { IdeaGrid } from '@/components/idea-grid';
import { PageHead } from '@/components/shared';
import { getIdeas } from '@/lib/discovery';

export const metadata = { title: 'Saved ideas' };
export default async function Saved() {
  return <div className="discovery"><PageHead title="Saved ideas" description="Projects you’ve saved on this browser." /><IdeaGrid ideas={await getIdeas()} savedOnly /></div>;
}
