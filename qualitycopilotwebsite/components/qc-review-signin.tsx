'use client';

import {useState,type FormEvent} from 'react';

export function QcReviewSignin({
  onSignedIn
}:{
  onSignedIn:(name:string)=>void;
}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();

    if(busy)return;

    const form=event.currentTarget;
    const values=new FormData(form);

    setBusy(true);
    setError('');

    try{
      const response=await fetch('/api/review-session',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          email:values.get('email'),
          password:values.get('password')
        })
      });

      const result=await response.json();

      if(!response.ok||!result.authenticated){
        throw Error(result.message||'Unable to sign in.');
      }

      form.reset();
      onSignedIn(result.name||'Customer');
    }catch(error){
      setError(
        error instanceof Error
          ?error.message
          :'Unable to sign in.'
      );
    }finally{
      setBusy(false);
    }
  }

  return <form
    onSubmit={submit}
    className="qc-review-signin"
  >
    <p>Sign in with your customer account to write a review.</p>

    <label>
      Email address
      <input
        name="email"
        type="email"
        autoComplete="username"
        maxLength={254}
        required
        disabled={busy}
      />
    </label>

    <label>
      Password
      <input
        name="password"
        type="password"
        autoComplete="current-password"
        maxLength={256}
        required
        disabled={busy}
      />
    </label>

    {error&&<p role="alert">{error}</p>}

    <button
      type="submit"
      disabled={busy}
      className="qc-review-signin-button"
    >
      {busy?'Signing in...':'Sign in'}
    </button>

    <a href="/signin">Manage or create your customer account</a>
  </form>;
}