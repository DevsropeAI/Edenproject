import { Button, Empty, PageHead } from '@/components/shared';
export const metadata = { title: 'Find Professionals' };
export default function Professionals() {
  return <><PageHead title="Find Professionals" description="Discover contractors, architects and design professionals." /><Empty title="No professional profiles published yet" /><div className="actions"><Button href="/join">Join as a Professional →</Button></div></>;
}
