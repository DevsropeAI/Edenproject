import { signIn } from './sign-in';

export default async function Login({ searchParams }) {
  const { error, changed } = await searchParams;
  const errors = {
    config:'Set the admin key and password before signing in.',
    unavailable:'Admin sign-in is temporarily unavailable.',
    credentials:'Incorrect username or password.',
  };

  return (
    <main className="admin-login">
      <section className="admin-login__card" aria-labelledby="admin-login-title">
        <img className="login-logo" src="/brand/qualitycopilot-logo.png" alt="QualityCopilot" width={680} height={130}/>
        <h1 id="admin-login-title">Admin sign in</h1>
        <p className="admin-login__intro">Sign in to manage the marketplace.</p>
        {changed === '1' && <p role="status">Password changed. Sign in with your new password.</p>}
        {error && (
          <p className="admin-login__error" role="alert">
            {Object.hasOwn(errors,error) ? errors[error] : errors.credentials}
          </p>
        )}
        <form action={signIn} className="admin-login__form">
          <label>
            Username
            <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button type="submit">Sign in <span aria-hidden="true">→</span></button>
        </form>
      </section>
    </main>
  );
}
