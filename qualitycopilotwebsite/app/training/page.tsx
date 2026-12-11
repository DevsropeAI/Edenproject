import Link from 'next/link';
import { data } from '@/lib/data';
import { Button, FranchisePanel, PageHead, SectionHead, Steps, TrainingPanel } from '@/components/shared';
export const metadata = { title: 'Training & Contractor Development' };
export default function Training() {
  return <><PageHead title="Training & Contractor Development" description="Learn home design, renovation and construction skills. Develop your practical experience and explore a path to running your own business." /><TrainingPanel /><section className="section"><SectionHead title="Training Programs" description="Explore the proposed learning tracks." /><div className="course-grid">{data.courses.map(course => <article className="course" key={course.id}><Link href={`/training/${course.id}`}><img src={course.image} alt={course.title} loading="lazy" /></Link><div className="course-body"><h3>{course.title}</h3><p>{course.description}</p><Button href={`/training/${course.id}`} kind="outline">View Program →</Button></div></article>)}</div></section><section className="section"><SectionHead title="From Training to Business" description="Build your skills, demonstrate readiness and explore franchise opportunities." /><Steps /></section><FranchisePanel /></>;
}
