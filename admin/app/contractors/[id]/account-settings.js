'use client';

import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {updateContractorCredentials} from '../../contractor-account-actions';
import ui from './showcase.module.css';

export default function AccountSettings({contractorId,currentEmail}){
  const router=useRouter();
  const inFlight=useRef(false);
  const [open,setOpen]=useState(false);
  const [email,setEmail]=useState(currentEmail??'');
  const [password,setPassword]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');

  async function save(event){
    event.preventDefault();
    if(inFlight.current)return;
    setError('');
    setMessage('');

    const normalized=email.trim().toLowerCase();

    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)){
      setError('Enter a valid email address.');
      return;
    }

    if(password!==confirmation){
      setError('Passwords do not match.');
      return;
    }

    if(password&&(password.length<8||password.length>256)){
      setError('Password must contain 8 to 256 characters.');
      return;
    }

    if(normalized===currentEmail&&!password){
      setError('No changes to save.');
      return;
    }

    if(!window.confirm(
      'Update contractor login credentials? Existing sessions will be signed out. This also affects any customer role linked to this account.'
    ))return;

    inFlight.current=true;
    setBusy(true);

    try{
      const result=await updateContractorCredentials(
        contractorId,
        {
          email:normalized,
          ...(password?{password}:{})
        }
      );

      if(!result.ok)throw Error(
        result.message||'Could not update login credentials.'
      );

      setEmail(result.email??normalized);
      setPassword('');
      setConfirmation('');
      setShow(false);
      setOpen(false);
      setMessage('Login credentials updated successfully.');
      router.refresh();

    }catch(failure){
      setError(failure.message||'Could not update login credentials.');
    }finally{
      inFlight.current=false;
      setBusy(false);
    }
  }

  function cancel(){
    setOpen(false);
    setEmail(currentEmail??'');
    setPassword('');
    setConfirmation('');
    setShow(false);
    setError('');
  }

  return <section className={ui.panel}>
    <header className={ui.panelHeader}>
      <div>
        <h2>Account settings</h2>
        <p>Manage contractor login credentials.</p>
      </div>
      {!open&&<button
        type="button"
        className="button-secondary"
        onClick={()=>{
          setEmail(currentEmail??'');
          setMessage('');
          setOpen(true);
        }}>
        Edit login credentials
      </button>}
    </header>

    {!open&&<p>Login email: {currentEmail}</p>}

    {open&&<form onSubmit={save}>
      <fieldset className={ui.form} disabled={busy}>
        <label>Login email
          <input
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            value={email}
            onChange={event=>setEmail(event.target.value)}
          />
        </label>

        <label>New password (optional)
          <input
            type={show?'text':'password'}
            minLength={8}
            maxLength={256}
            autoComplete="new-password"
            value={password}
            onChange={event=>setPassword(event.target.value)}
          />
        </label>

        <label>Confirm new password
          <input
            type={show?'text':'password'}
            maxLength={256}
            autoComplete="new-password"
            value={confirmation}
            onChange={event=>setConfirmation(event.target.value)}
          />
        </label>

        <div className={ui.actions}>
          <button
            type="button"
            className="button-secondary"
            onClick={()=>setShow(value=>!value)}>
            {show?'Hide password':'Show password'}
          </button>
        </div>

        <p className={ui.full}>
          Leave the password blank to keep the existing password.
          Changing credentials signs the account out of existing sessions.
        </p>
      </fieldset>

      <div className={ui.actions}>
        <button
          type="button"
          className="button-secondary"
          disabled={busy}
          onClick={cancel}>
          Cancel
        </button>

        <button
          type="submit"
          className="button-primary"
          disabled={busy}>
          {busy?'Saving...':'Save login credentials'}
        </button>
      </div>
    </form>}

    {error&&<p role="alert" className={ui.error}>{error}</p>}
    {message&&<p role="status" className={ui.message}>{message}</p>}
  </section>;
}