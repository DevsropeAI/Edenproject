import { DemoForm } from '@/components/demo-form';
import { PageHead } from '@/components/shared';
export const metadata = { title: 'Sign in' };
export default function SignIn() {
  return <><PageHead title="Sign in" description="This is a front-end preview. No data is transmitted or stored." /><DemoForm type="signin" /></>;
}
