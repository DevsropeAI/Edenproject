'use server';

import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {changeAdminPassword,maximumPasswordLength,minimumPasswordLength,sessionCookie} from '../../admin-auth';

const errors = {
  current:'The current password is incorrect.',
  length:`Use between ${minimumPasswordLength} and ${maximumPasswordLength} characters for the new password.`,
  mismatch:'The new passwords do not match.',
  same:'Choose a different password.',
  busy:'Another password change is in progress. Try again shortly.',
};

export async function updatePassword(_previous,formData) {
  const jar = await cookies();
  let result;
  try {
    result = await changeAdminPassword(jar.get(sessionCookie)?.value,formData.get('currentPassword'),
      formData.get('newPassword'),formData.get('confirmation'));
  } catch {
    return {error:'The password could not be saved. Please try again.'};
  }
  if (result === 'session') redirect('/login');
  if (result) return {error:errors[result]};
  jar.delete(sessionCookie);
  redirect('/login?changed=1');
}
