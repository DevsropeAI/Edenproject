import Link from 'next/link';
import { data } from '@/lib/data';
import { Icon } from './icons';
import { getCategories } from '@/lib/project-source';
import type { ProjectCategory } from '@/lib/project-types';

export function Button({ href, children, kind = '' }: { href: string; children: React.ReactNode; kind?: string }) {
  return <Link className={`btn ${kind}`} href={href}>{children}</Link>;
}
export function PageHead({ title, description, crumb }: { title: string; description: string; crumb?: string }) {
  return <div className="page-head"><div className="crumb"><Link href="/">Home</Link> / {crumb || title}</div><h1>{title}</h1><p>{description}</p></div>;
}
export function SectionHead({ title, description, href, label = 'View all →' }: { title: string; description?: string; href?: string; label?: string }) {
  return <div className="section-head"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{href && <Link className="text-link" href={href}>{label}</Link>}</div>;
}
export function Empty({ title }: { title: string }) {
  return <div className="empty"><h3>{title}</h3><p>Content will appear here when it is published from the admin panel.</p></div>;
}
/** Main categories, each followed by its subcategories (admin order). */
export function orderedCategories(categories: ProjectCategory[]) {
  return categories.filter(c => !c.parent).flatMap(main => [main, ...categories.filter(c => c.parent === main.id)]);
}
export function CategoryCard({ c }: { c: ProjectCategory }) {
  return <Link className="category-card" href={`/categories/${c.id}`}><img src={c.image} alt={c.name} loading="lazy" /><div className="cat-bottom"><Icon name={c.icon} /><strong>{c.name}</strong><span>↗</span></div></Link>;
}
/** Category cards. `grouped` shows each main category with its subcategories. */
export async function CategoryCards({ grouped = false }: { grouped?: boolean }) {
  const categories = await getCategories();
  if (!categories.length) return <Empty title="No categories yet" />;
  if (!grouped) return <div className="category-grid">{orderedCategories(categories).map(c => <CategoryCard key={c.id} c={c} />)}</div>;
  return <>{categories.filter(c => !c.parent).map(main => <section key={main.id} className="category-group">
    <div className="section-head"><div><h2>{main.name}</h2></div><Link className="text-link" href={`/categories/${main.id}`}>View all {main.name} →</Link></div>
    <div className="category-grid">{[main, ...categories.filter(c => c.parent === main.id)].map(c => <CategoryCard key={c.id} c={c} />)}</div>
  </section>)}</>;
}
export async function QuickCategories() {
  const categories = orderedCategories(await getCategories());
  return <div className="quick-cats">{categories.map(c => <Link key={c.id} href={`/categories/${c.id}`}><Icon name={c.icon} />{c.name}</Link>)}<Link href="/categories"><Icon name="grid" />All categories →</Link></div>;
}
export function Steps() {
  return <div className="steps">{[['Learn', 'Practical skills from experts'], ['Get assessed', 'Demonstrate project readiness'], ['Get projects', 'Build your portfolio and clients'], ['Go franchise', 'Apply to run your own business']].map(([title, description], i) => <div className="step" key={title}><div className="number">0{i + 1}</div><div><strong>{title}</strong><p>{description}</p></div></div>)}</div>;
}
export function TrainingPanel() {
  return <div className="training-panel"><div><div className="eyebrow">Learn · Practice · Build a business</div><h2>Learn Home Design &amp; Construction</h2><p>Practical training to help you design, manage projects, work with clients and develop into a professional contractor.</p><div className="actions"><Button href="/training">Browse Training →</Button></div></div><img src="/images/training-contractor.webp" alt="Illustrative contractor portrait" loading="lazy" /><div className="benefits">{[['learn', 'Hands-on Training', 'Real projects and industry tools'], ['check', 'Skills Assessment', 'Work toward contractor readiness'], ['brief', 'Start Working', 'Build a portfolio and find opportunities'], ['house', 'Go Further', 'Explore franchise ownership']].map(([icon, title, description]) => <div className="benefit" key={title}><div className="iconbox"><Icon name={icon} /></div><div><strong>{title}</strong><p>{description}</p></div></div>)}</div></div>;
}
export function FranchisePanel() {
  return <div className="franchise-panel"><img src="/images/franchise-office.webp" alt="Illustrative franchise storefront" loading="lazy" /><div><h2>Own a Home Design Franchise <em>in Your City</em></h2><p>Learn about the training, business systems and ongoing support available to eligible franchise partners.</p><div className="actions"><Button href="/franchise">Explore Franchise →</Button></div></div><ul><li>Practical training and assessment</li><li>Branding and business tools</li><li>Project management systems</li><li>Marketing and operational guidance</li></ul></div>;
}
