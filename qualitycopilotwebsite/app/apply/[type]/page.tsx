import { notFound, redirect } from 'next/navigation';
import { DemoForm } from '@/components/demo-form';
import { PageHead } from '@/components/shared';
export function generateStaticParams() { return [{ type: 'training' }, { type: 'franchise' }]; }
export async function generateMetadata({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  return { title: type === 'professional' ? 'Join as a professional' : type === 'franchise' ? 'Franchise application' : 'Training registration' };
}
export default async function Apply({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (type === 'professional') redirect((process.env.PROFESSIONAL_APP_URL || 'https://app.qualitycopilot.ca').replace(/\/$/, '') + '/register/contractor');
  if (type !== 'training' && type !== 'franchise') notFound();
  return <><PageHead title={type === 'franchise' ? 'Franchise application' : 'Training registration'} description="This is a front-end preview. No data is transmitted or stored." /><DemoForm type={type} /></>;
}
