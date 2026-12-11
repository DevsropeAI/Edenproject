'use client';

import { useSite } from './site-shell';

export function DemoForm({ type }: { type: 'signin' | 'join' | 'training' | 'franchise' }) {
  const { notify } = useSite();
  const account = type === 'signin' || type === 'join';
  return <form className="form" onSubmit={event => { event.preventDefault(); notify('Preview only — connect your backend to submit.'); }}>
    {type !== 'signin' && <label>Full name<input name="name" required autoComplete="name" /></label>}
    <label>Email address<input name="email" type="email" required autoComplete="email" /></label>
    {account ? <label>Password<input name="password" type="password" required autoComplete={type === 'signin' ? 'current-password' : 'new-password'} /></label> : <><label>City<input name="city" required autoComplete="address-level2" /></label><label>Phone (optional)<input type="tel" name="phone" autoComplete="tel" /></label></>}
    <button className="btn dark">{type === 'signin' ? 'Sign in' : 'Continue'} →</button><p className="notice">Demo only — authentication and submission require your existing backend.</p>
  </form>;
}
