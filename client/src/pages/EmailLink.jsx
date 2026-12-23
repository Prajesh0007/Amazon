import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../api/apiClient';
import { Link } from '../components/Link';
import { Button, Field, Notice } from '../components/ui';
import { useAction, useTitle } from '../lib/hooks';
import Scene from '../three/Scene';

const WORDS = {
  forgot: ['Forgot your password?', 'Enter your email and we send you a link to choose a new one.', 'Send the link', 'If that email has an account, a link is on its way. It works for one hour. Look in your spam folder too.'],
  reset: ['Choose a new password', 'You will be signed out everywhere else.', 'Save password', 'Your new password is saved. Sign in with it.'],
  verify: ['Confirm your email', 'Then we can send you news of your orders, and help if you forget your password.', 'Confirm', 'Your email is confirmed.'],
};

/** The three pages that work with emailed links. The secret part of the address stays in the browser until you press the button. */
export default function EmailLink({ kind }) {
  const [title, text, action, done] = WORDS[kind];
  useTitle(title);
  const token = useLocation().hash.slice(1);
  const [value, setValue] = useState('');
  const [sent, setSent] = useState(false);
  const run = useAction(async () => {
    await api.post(`/auth/${kind}`, { forgot: { email: value }, reset: { token, password: value }, verify: { token } }[kind], { skipRefresh: true });
    setSent(true);
  });
  return (
    <div className="wrap grid items-center gap-8 py-8 md:min-h-[34rem] md:grid-cols-2">
      <div className="order-2 md:order-1">
        <h1 className="text-5xl">{title}</h1>
        <p className="mb-6 mt-2 text-lg text-soft">{text}</p>
        {sent ? <><Notice>{done}</Notice><Button to={kind === 'verify' ? '/' : '/login'} variant="primary" className="mt-4">{kind === 'verify' ? 'Go to the town' : 'Go to sign in'}</Button></> : (
          <form className="grid max-w-md gap-4" onSubmit={(event) => { event.preventDefault(); run.run(); }}>
            {kind === 'forgot' && <Field label="Email" type="email" autoComplete="email" required maxLength={254} value={value} onChange={(event) => setValue(event.target.value)} />}
            {kind === 'reset' && <Field label="New password" type="password" autoComplete="new-password" hint="At least 8 characters. A short sentence works well." required minLength={8} maxLength={72} value={value} onChange={(event) => setValue(event.target.value)} />}
            {run.error && <Notice tone="error"><p>{run.error}</p>{kind === 'reset' && <Link to="/forgot" className="link">Send a new link</Link>}</Notice>}
            <Button type="submit" variant="primary" busy={run.busy} className="justify-self-start">{action}</Button>
          </form>
        )}
      </div>
      <Scene scene="door" className="order-1 h-56 sm:h-72 md:order-2 md:h-[28rem]" />
    </div>
  );
}
