'use client';

import {useActionState} from 'react';
import {updatePassword} from './actions';

export default function PasswordForm({minimum,maximum}) {
  const [state,action,pending] = useActionState(updatePassword,null);
  return <form action={action} className="admin-login__form">
    {state?.error && <p role="alert" className="admin-login__error">{state.error}</p>}
    <label>Current password
      <input name="currentPassword" type="password" autoComplete="current-password" maxLength={1024} required />
    </label>
    <label>New password
      <input name="newPassword" type="password" autoComplete="new-password" minLength={minimum} maxLength={maximum} required />
    </label>
    <label>Confirm new password
      <input name="confirmation" type="password" autoComplete="new-password" minLength={minimum} maxLength={maximum} required />
    </label>
    <button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Change password'}</button>
  </form>;
}
