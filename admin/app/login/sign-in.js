'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { authenticateAdmin, sessionCookie, sessionSeconds } from '../../admin-auth';

export async function signIn(formData) {
  const result = await authenticateAdmin(formData.get('username'),formData.get('password'))
    .catch(() => ({error:'unavailable'}));
  if (result.error) redirect('/login?error='+result.error);
  const requestHeaders = await headers();
  (await cookies()).set(sessionCookie, result.session, {
    httpOnly: true, sameSite: 'strict', path: '/', maxAge: sessionSeconds,
    secure: requestHeaders.get('x-forwarded-proto') === 'https',
  });
  redirect('/');
}
