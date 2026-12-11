import { notFound } from 'next/navigation';
import { DemoForm } from '@/components/demo-form';
import { PageHead } from '@/components/shared';
export function generateStaticParams() { return [{ type: 'training' }, { type: 'franchise' }]; }
export async function generateMetadata({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  return { title: type === 'franchise' ? 'Franchise application' : 'Training registration' };
}
export default async function Apply({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (type !== 'training' && type !== 'franchise') notFound();
  return <><PageHead title={type === 'franchise' ? 'Franchise application' : 'Training registration'} description="This is a front-end preview. No data is transmitted or stored." /><DemoForm type={type} /></>;
}
