import { CategoryCards, PageHead } from '@/components/shared';
export const metadata = { title: 'Browse All Categories' };
export default function Categories() {
  return <><PageHead title="Browse All Categories" description="Explore ideas by room, space or project type." /><CategoryCards grouped /></>;
}
