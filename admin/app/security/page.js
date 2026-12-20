import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {maximumPasswordLength,minimumPasswordLength,sessionCookie,validSession} from '../../admin-auth';
import PasswordForm from './password-form';

export const metadata = {title:'Change admin password'};

export default async function AdminSecurity() {
  if (!validSession((await cookies()).get(sessionCookie)?.value)) redirect('/login');
  return <main className="admin-login">
    <section className="admin-login__card" aria-labelledby="admin-password-title">
      <a href="/">← Admin Control Center</a>
      <h1 id="admin-password-title">Change admin password</h1>
      <p className="admin-login__intro">Use at least {minimumPasswordLength} characters. Saving signs out all Admin sessions.</p>
      <PasswordForm minimum={minimumPasswordLength} maximum={maximumPasswordLength} />
    </section>
  </main>;
}
