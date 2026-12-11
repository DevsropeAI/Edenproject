import { Icon } from '@/components/icons';
import { Button, FranchisePanel, PageHead, SectionHead, Steps } from '@/components/shared';
export const metadata = { title: 'Own a Home Design Franchise' };
export default function Franchise() {
  return <><PageHead title="Own a Home Design Franchise" description="A pathway from practical training to contractor development and franchise ownership." /><FranchisePanel /><section className="section"><SectionHead title="What Franchise Partners Receive" description="Proposed program areas — confirm the commercial terms with your team." /><div className="service-grid">{[['Training & Assessment', 'learn'], ['Brand & Business Systems', 'house'], ['Project & Client Tools', 'brief'], ['Ongoing Business Support', 'check']].map(([title, icon]) => <article key={title}><Icon name={icon} /><h3>{title}</h3></article>)}</div></section><section className="section"><SectionHead title="Your Franchise Journey" /><Steps /><div className="actions"><Button href="/apply/franchise">Apply for Franchise →</Button></div></section></>;
}
