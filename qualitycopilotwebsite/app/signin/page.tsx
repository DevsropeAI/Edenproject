import { redirect } from 'next/navigation';
import { customerApp } from '@/lib/discovery';
export const metadata = { title: 'Sign in' };
export default function SignIn() {
  redirect(`${customerApp}/login`);
}
