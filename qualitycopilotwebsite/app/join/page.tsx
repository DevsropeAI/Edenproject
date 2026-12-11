import { DemoForm } from '@/components/demo-form';
import { PageHead } from '@/components/shared';
export const metadata = { title: 'Create your account' };
export default function Join() {
  return <><PageHead title="Create your account" description="This is a front-end preview. No data is transmitted or stored." /><DemoForm type="join" /></>;
}
