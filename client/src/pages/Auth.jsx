import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Link } from '../components/Link';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Field, Loading, Notice } from '../components/ui';
import { useAction, useTitle } from '../lib/hooks';
import { siteAt, siteOfRole } from '../lib/sites';
import useAppStore, { isDemo } from '../store/useAppStore';
import useAuthStore from '../store/useAuthStore';
import Scene from '../three/Scene';


/** Only addresses inside this app, so a crafted link cannot send someone elsewhere after signing in. */
const safePath = (path) => (typeof path === 'string' && /^\/(?!\/)/.test(path) && !/^\/(\w+\/)?(login|register)/.test(path) ? path : null);

export default function Auth({ register = false }) {
  useTitle(register ? 'Create an account' : 'Sign in');
  const { pathname, state } = useLocation();
  const site = siteAt(pathname);
  const home = site?.home || '';
  const { user, ready } = useAuthStore();
  const demo = useAppStore(isDemo);
  const canMail = useAppStore((state) => state.health?.email);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [shown, setShown] = useState(false);
  const [code, setCode] = useState(null); // Text once the server has asked for it.
  const bind = (name) => ({ value: form[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }) });

  const submit = useAction(async () => {
    const store = useAuthStore.getState();
    if (register) await store.signUp(form.name, form.email, form.password);
    else if ((await store.signIn(form.email, form.password, code || undefined)).needsCode) setCode('');
  });

  // Runs after a successful sign-in too, and picks the right desk for each role.
  if (user) return <Navigate to={safePath(state?.from) || (site && !site.roles.includes(user.role) ? site.join || '/' : siteOfRole(user.role)?.desk) || '/'} replace />;
  if (!ready) return <Loading />;

  return (
    <div className="wrap grid items-center gap-8 py-8 md:min-h-[34rem] md:grid-cols-2">
      <div className="order-2 md:order-1">
        <h1 className="text-5xl">{site ? (register ? site.joinButton : `Sign in to ${site.name}`) : register ? 'Get a key to the town' : 'Welcome back'}</h1>
        <p className="mb-6 mt-2 text-lg text-soft">{site ? (register ? 'First create an account, then tell us about your work.' : 'This page is only for people who work here.') : register ? 'One account works in all seven shops.' : 'Sign in to order, book and see your history.'}</p>
        {demo ? (
          <Notice>Accounts are switched off in this preview because no database is connected. You can still look around every shop.</Notice>
        ) : (
          <form
            className="grid max-w-md gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit.run();
            }}
          >
            {code !== null ? <Field label="Code from your authenticator app" hint="The 6 digits it shows now, or one of your backup codes" autoComplete="one-time-code" autoFocus required minLength={6} maxLength={24} error={submit.fields.code} value={code} onChange={(event) => setCode(event.target.value)} /> : <>
            {register && <Field label="Your name" autoComplete="name" required minLength={2} maxLength={60} error={submit.fields.name} {...bind('name')} />}
            <Field label="Email" type="email" autoComplete="email" required maxLength={254} error={submit.fields.email} {...bind('email')} />
            <Field label="Password" hint={register ? 'At least 8 characters. A short sentence works well.' : undefined} error={submit.fields.password}>
              {(control) => (
                <div className="relative">
                  <input {...control} className="input !pr-13" type={shown ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 8 : 1} maxLength={72} {...bind('password')} />
                  <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'} className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-[8px] text-soft hover:text-ink">
                    {shown ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                  </button>
                </div>
              )}
            </Field>
            </>}
            {submit.error && Object.keys(submit.fields).length === 0 && <Notice tone="error">{submit.error}</Notice>}
            <Button type="submit" variant="primary" busy={submit.busy}>{register ? 'Create account' : 'Sign in'}</Button>
            {code !== null ? <Button onClick={() => setCode(null)}>Back</Button> : <p>
              {register ? 'Already have an account?' : 'New here?'}{' '}
              <Link className="link" to={`${home}/${register ? 'login' : 'register'}`} state={state}>{register ? 'Sign in' : 'Create an account'}</Link>
            </p>}
            {!register && code === null && canMail && <p><Link className="link" to="/forgot">Forgot your password?</Link></p>}
          </form>
        )}
      </div>
      <Scene scene="door" className="order-1 h-56 sm:h-72 md:order-2 md:h-[28rem]" />
    </div>
  );
}
