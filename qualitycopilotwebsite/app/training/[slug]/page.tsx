import { notFound } from 'next/navigation';
import { data } from '@/lib/data';
import { Button, PageHead } from '@/components/shared';
export function generateStaticParams() { return data.courses.map(c => ({ slug: c.id })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: data.courses.find(c => c.id === slug)?.title || 'Program not found' };
}
export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const course = data.courses.find(c => c.id === slug);
  if (!course) notFound();
  return <><PageHead title={course.title} description={course.description} crumb={`Training / ${course.title}`} /><div className="detail"><img className="detail-image" src={course.image} alt={course.title} /><div><h2>Program overview</h2><p>Develop practical skills through guided learning and project exercises.</p><p className="notice">Illustrative curriculum. Course duration, fees and enrollment requirements must be supplied by your team.</p><Button href="/apply/training">Register Interest →</Button></div></div><section className="section"><h2>Course curriculum</h2><ol className="course-modules">{course.modules.map((module, i) => <li key={module}>0{i + 1} &nbsp; {module}</li>)}</ol></section></>;
}
