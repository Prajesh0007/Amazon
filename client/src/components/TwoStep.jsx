import { useState } from 'react';
import { encode } from 'uqr';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { useAction } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import { Button, Field, Notice } from './ui';

/** Drawn dark on white in both themes, because cameras expect that. */
function QrCode({ text }) {
  const { data, size } = encode(text, { border: 2 });
  const squares = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  return <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code for your authenticator app" className="w-52 rounded-[10px] bg-white" shapeRendering="crispEdges"><path d={squares} fill="#000" /></svg>;
}

const digits = { inputMode: 'numeric', autoComplete: 'one-time-code', pattern: '[0-9]{6}', maxLength: 6, title: 'The 6 digits in your app' };

/** Connects an authenticator app to an admin account, or moves it to a new phone. */
export default function TwoStep({ again = false, onDone }) {
  const [form, setForm] = useState({ password: '', old: '', code: '' });
  const [made, setMade] = useState(null);
  const [done, setDone] = useState(null);
  const [saved, setSaved] = useState(false);
  const bind = (name) => ({ value: form[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }) });
  const begin = useAction(async () => setMade((await api.post('/auth/two-step/start', { password: form.password, code: form.old || undefined })).data));
  const confirm = useAction(async () => setDone((await api.post('/auth/two-step/confirm', { code: form.code })).data));
  const submit = (action) => (event) => { event.preventDefault(); action.run(); };

  if (done) {
    const text = done.backup.join('\n');
    return (
      <div className="grid max-w-xl gap-4">
        <h2 className="text-2xl">Keep these backup codes</h2>
        <p>If you lose your phone, one of these lets you in. Each works once. They are not shown again, so write them down or save them somewhere safe, but not on that phone.</p>
        <ul className="grid gap-x-6 gap-y-1 font-mono sm:grid-cols-2" translate="no">{done.backup.map((code) => <li key={code}>{code}</li>)}</ul>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => navigator.clipboard.writeText(text).then(() => toast.success('Copied'), () => toast.error('Copying did not work. Write them down.'))}>Copy</Button>
          <a className="btn" download="town-backup-codes.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}>Download</a>
        </div>
        <label className="flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={saved} onChange={(event) => setSaved(event.target.checked)} /> I have saved them</label>
        {/* Only now does the rest of the page hear of it, so it cannot replace the codes before they are read. */}
        <Button variant="primary" disabled={!saved} className="justify-self-start" onClick={() => { useAuthStore.getState().accept(done); onDone?.(); }}>Finish</Button>
      </div>
    );
  }
  if (made) {
    return (
      <form className="grid max-w-xl gap-4" onSubmit={submit(confirm)}>
        <h2 className="text-2xl">Scan this with your app</h2>
        <p>Open Google Authenticator, Microsoft Authenticator or a similar app, add an account and point the camera here.</p>
        <QrCode text={made.link} />
        <p className="text-soft">No camera? In the app choose “Enter a setup key” and type this. It is not a backup code, and nobody else may see it: <strong className="break-all font-mono text-ink" translate="no">{made.secret.match(/.{4}/g).join(' ')}</strong></p>
        <Field label="The 6 digits it shows now" required {...digits} error={confirm.fields.code} {...bind('code')} />
        {confirm.error && !confirm.fields.code && <Notice tone="error">{confirm.error}</Notice>}
        <Button type="submit" variant="primary" busy={confirm.busy} className="justify-self-start">Connect my phone</Button>
      </form>
    );
  }
  return (
    <form className="grid max-w-xl gap-4" onSubmit={submit(begin)}>
      <h2 className="text-2xl">{again ? 'Move to a new phone' : 'Protect the admin desk with your phone'}</h2>
      <p>{again ? 'You also get new backup codes. Your old phone works until the new one is connected.' : 'From now on, signing in needs your password and a code from your phone, so a stolen password is not enough. First install a free app such as Google Authenticator.'}</p>
      <Field label="Your password" type="password" autoComplete="current-password" required maxLength={200} {...bind('password')} />
      {again && <Field label="A code from your old phone, or a backup code" autoComplete="one-time-code" required minLength={6} maxLength={24} {...bind('old')} />}
      {begin.error && <Notice tone="error">{begin.error}</Notice>}
      <Button type="submit" variant="primary" busy={begin.busy} className="justify-self-start">Continue</Button>
    </form>
  );
}
