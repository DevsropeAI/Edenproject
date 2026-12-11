import { signIn } from './sign-in';

export default async function Login({ searchParams }) {
  const { error } = await searchParams;

  return (
    <main className="admin-login">
      <section className="admin-login__card" aria-labelledby="admin-login-title">
        <img className="login-logo" src="/brand/qualitycopilot-logo.png" alt="QualityCopilot" width={680} height={130}/>
        <h1 id="admin-login-title">Admin sign in</h1>
        <p className="admin-login__intro">Sign in to manage the marketplace.</p>
        {error && (
          <p className="admin-login__error" role="alert">
            {error === 'config' ? 'Set the admin key and password before signing in.' : 'Incorrect username or password.'}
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
