import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import SkillPicker from '../components/SkillPicker';
import { Button, Field, Loading, Notice, PageHead } from '../components/ui';
import { day } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import Scene from '../three/Scene';

const JOBS = {
  seller: { title: 'Open a shop', text: 'List products, food or groceries, and send out your own orders.', name: 'Shop name', note: 'What will you sell?', path: '/seller' },
  captain: { title: 'Deliver, drive or repair', text: 'Bring food, groceries, medicines or shopping, drive passengers, meet hotel guests or do home visits. You choose which live orders to take.', name: 'Your name or company', note: 'What do you drive, or which trade do you know?', path: '/captain-dashboard' },
};

export default function Partner() {
  useTitle('Sell or take jobs');
  const user = useAuthStore((state) => state.user);
  const mine = useApi('/applications/mine');
  const [role, setRole] = useState('seller');
  const [form, setForm] = useState({ businessName: '', note: '' });
  const [skills, setSkills] = useState([]);
  const send = useAction(async () => {
    const { data } = await api.post('/applications', { role, businessName: form.businessName, note: form.note || undefined, skills: role === 'captain' ? skills : undefined });
    mine.setData(data);
    toast.success('Application sent');
  });

  if (JOBS[user.role]) return <Navigate to={JOBS[user.role].path} replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (mine.loading) return <Loading />;
  const last = mine.data;
  const waiting = last?.status === 'pending';

  return (
    <div className="wrap max-w-5xl py-8">
      <PageHead title="Work in the town" scene={{ scene: 'hub', id: 'HomeService' }}>A person looks at every application before an account gets more access.</PageHead>
      {mine.error && <Notice tone="error">{mine.error}</Notice>}
      {waiting && <Notice><strong>{last.businessName}</strong> is waiting for review. You applied on {day(last.createdAt)}. Your new desk appears in the account menu after approval.</Notice>}
      {last?.status === 'approved' && <Notice><p>You are approved. Sign out and in again to open your desk.</p></Notice>}
      {last?.status === 'rejected' && <Notice className="mb-6">Your last application was not accepted. You can apply again with more detail.</Notice>}

      {!waiting && last?.status !== 'approved' && !mine.error && (
        <form
          className="grid gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            send.run();
          }}
        >
          <fieldset className="arrives grid gap-4 sm:grid-cols-2">
            <legend className="sr-only">What do you want to do?</legend>
            {Object.entries(JOBS).map(([id, job]) => (
              <label key={id} className={`block-card cursor-pointer overflow-hidden has-focus-visible:outline-3 has-focus-visible:outline-hue ${role === id ? '!border-hue' : ''}`}>
                <Scene scene={id === 'seller' ? 'hub' : 'vehicle'} id={id === 'seller' ? 'Grocery' : 'Auto'} className="h-44" />
                <span className="flex items-start gap-3 p-5">
                  <input type="radio" name="role" className="mt-1.5 size-4 accent-[var(--teal)]" checked={role === id} onChange={() => setRole(id)} />
                  <span><span className="block font-display text-2xl leading-tight">{job.title}</span><span className="text-soft">{job.text}</span></span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="block-card grid max-w-xl gap-4 p-5 sm:p-6">
            <Field label={JOBS[role].name} required minLength={2} maxLength={80} value={form.businessName} error={send.fields.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} />
            {role === 'captain' && <SkillPicker label="What can you do?" value={skills} onChange={setSkills} />}
            <Field label={JOBS[role].note} error={send.fields.note}>
              {(control) => <textarea {...control} className="input" maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />}
            </Field>
            {send.error && !Object.keys(send.fields).length && <Notice tone="error">{send.error}</Notice>}
            <Button type="submit" variant="primary" busy={send.busy} disabled={role === 'captain' && !skills.length} className="justify-self-start">Send application</Button>
          </div>
        </form>
      )}
    </div>
  );
}
