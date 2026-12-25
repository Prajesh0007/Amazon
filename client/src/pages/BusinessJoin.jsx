import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { Button, Field, Loading, Notice, PageHead } from '../components/ui';
import { day } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';

const KINDS = ['Restaurant', 'Shop', 'Grocery store', 'Place to stay'];

export default function BusinessJoin() {
  useTitle('Open a shop');
  const user = useAuthStore((state) => state.user);
  const mine = useApi('/applications/mine');
  const [form, setForm] = useState({ businessName: '', kind: KINDS[0], note: '' });
  const send = useAction(async () => {
    const { data } = await api.post('/applications', { role: 'seller', businessName: form.businessName, note: `${form.kind}. ${form.note}`.trim() });
    mine.setData(data);
    toast.success('Application sent');
  });
  if (['seller', 'pharmacist'].includes(user.role)) return <Navigate to="/business/desk" replace />;
  if (user.role !== 'user') return <div className="wrap py-10"><Notice>This account is already used for something else. Sign out and create one just for your shop.</Notice></div>;
  if (mine.loading && !mine.data) return <Loading />;
  const last = mine.data;
  const waiting = last?.status === 'pending';
  return (
    <div className="wrap max-w-3xl py-8">
      <PageHead title="Open a shop">A person looks at every application before anyone can sell.</PageHead>
      {mine.error && <Notice tone="error">{mine.error}</Notice>}
      {waiting && <Notice><strong>{last.businessName}</strong> is waiting for review. You applied on {day(last.createdAt)}.</Notice>}
      {last?.status === 'approved' && <Notice>You are approved. Sign out and in again to open your desk.</Notice>}
      {last?.status === 'rejected' && <Notice tone="error" className="mb-6">Your last application was not accepted. {last.reason} You can apply again.</Notice>}
      {!waiting && last?.status !== 'approved' && !mine.error && (
        <form className="block-card grid gap-5 p-5 sm:p-6" onSubmit={(event) => { event.preventDefault(); send.run(); }}>
          <fieldset><legend className="mb-1.5 font-semibold">What do you run?</legend><div className="flex flex-wrap gap-2">{KINDS.map((kind) => <button key={kind} type="button" className="chip" aria-pressed={form.kind === kind} onClick={() => setForm({ ...form, kind })}>{kind}</button>)}</div></fieldset>
          <Field label="Its name" required minLength={2} maxLength={80} value={form.businessName} error={send.fields.businessName} onChange={(event) => setForm({ ...form, businessName: event.target.value })} />
          <Field label="What will you sell?" error={send.fields.note}>{(control) => <textarea {...control} className="input" maxLength={450} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />}</Field>
          {send.error && !Object.keys(send.fields).length && <Notice tone="error">{send.error}</Notice>}
          <Button type="submit" variant="primary" busy={send.busy} className="justify-self-start">Send application</Button>
        </form>
      )}
      <p className="mt-6 text-soft">Pharmacists are added by an admin, because they have to be registered.</p>
    </div>
  );
}
