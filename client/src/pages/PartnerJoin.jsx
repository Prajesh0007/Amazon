import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import PaperPhoto from '../components/PaperPhoto';
import SkillPicker from '../components/SkillPicker';
import { Button, Field, Loading, Notice, PageHead } from '../components/ui';
import { day, isoDay } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';
import { KINDS } from '../lib/skills';
import useAuthStore from '../store/useAuthStore';

const drives = (skills) => skills.some((skill) => skill === 'Ride' || skill.endsWith('delivery'));

/** Everything a person shows before they may carry someone's order or drive them. */
export default function PartnerJoin() {
  useTitle('Become a partner');
  const user = useAuthStore((state) => state.user);
  const mine = useApi('/applications/mine');
  const papers = useApi('/applications/papers');
  const [kind, setKind] = useState('');
  const [skills, setSkills] = useState([]);
  const [form, setForm] = useState({ businessName: user.name, pan: '', licence: '', licenceUntil: '', rc: '', note: '' });
  const bind = (name) => ({ value: form[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }), error: send.fields[`papers.${name}`] || send.fields[name] });
  const send = useAction(async () => {
    const { pan, licence, licenceUntil, rc, businessName, note } = form;
    const { data } = await api.post('/applications', { role: 'captain', businessName, skills, note: note || undefined, papers: { pan, ...(drives(skills) && { licence, licenceUntil, rc }) } });
    mine.setData(data);
    toast.success('Application sent');
  });
  if (user.role === 'captain') return <Navigate to="/partners/desk" replace />;
  if (user.role !== 'user') return <div className="wrap py-10"><Notice>This account is already used for something else. Sign out and create one just for partner work.</Notice></div>;
  if ((mine.loading && !mine.data) || !papers.data) return mine.error || papers.error ? <div className="wrap py-10"><Notice tone="error">{mine.error || papers.error}</Notice></div> : <Loading />;
  const last = mine.data?.role === 'captain' || mine.data?.status === 'pending' ? mine.data : null;
  const here = (kind) => papers.data.includes(kind);
  const got = (kind) => papers.setData((old) => [...new Set([...old, kind])]);
  const wanted = [['selfie', 'Photo of yourself', 'Your face, without a cap or mask'], ['pan', 'PAN card', 'The side with your name'], ...(drives(skills) ? [['licence', 'Driving licence', 'The front'], ['rc', 'RC book', 'The page with the vehicle number']] : []), ...(kind === 'trade' ? [['certificate', 'Trade certificate', 'ITI, NSDC or a letter from an employer']] : [])];

  return (
    <div className="wrap max-w-4xl py-8">
      <PageHead title="Become a partner">An admin checks your papers before you can start.</PageHead>
      {last?.status === 'pending' && <Notice>Your papers are being checked. You applied on {day(last.createdAt)}. We tell you here as soon as someone has decided.</Notice>}
      {last?.status === 'approved' && <Notice>You are approved. Sign out and in again to open your desk.</Notice>}
      {last?.status === 'rejected' && <Notice tone="error" className="mb-6">Your last application was not accepted. {last.reason} You can apply again.</Notice>}
      {!['pending', 'approved'].includes(last?.status) && (
        <form className="arrives grid gap-6" onSubmit={(event) => { event.preventDefault(); send.run(); }}>
          <section className="block-card grid gap-4 p-5 sm:p-6">
            <h2 className="text-2xl">What do you want to do?</h2>
            <div className="grid gap-3 sm:grid-cols-2">{KINDS.map(([id, name, text]) => <label key={id} className={`flex cursor-pointer items-start gap-3 rounded-[14px] border p-4 ${kind === id ? 'border-hue ring-1 ring-hue' : ''}`}><input type="radio" name="kind" className="mt-1 size-5 flex-none accent-[var(--hue)]" checked={kind === id} onChange={() => { setKind(id); setSkills([]); }} /><span><strong className="block text-lg">{name}</strong><span className="text-soft">{text}</span></span></label>)}</div>
            {kind && <SkillPicker key={kind} label="Choose everything you can do" trade={kind === 'trade'} value={skills} onChange={setSkills} />}
          </section>
          {skills.length > 0 && <>
            <section className="block-card grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
              <h2 className="text-2xl sm:col-span-2">Your papers</h2>
              <Field label="Your full name" hint="As on the PAN card" required minLength={2} maxLength={80} {...bind('businessName')} />
              <Field label="PAN" placeholder="ABCPE1234F" autoCapitalize="characters" autoComplete="off" required maxLength={12} {...bind('pan')} />
              {drives(skills) && <>
                <Field label="Driving licence number" placeholder="MH02 20190012345" autoCapitalize="characters" autoComplete="off" required maxLength={20} {...bind('licence')} />
                <Field label="Licence valid until" type="date" min={isoDay()} required {...bind('licenceUntil')} />
                <Field label="Vehicle number" hint="As on the RC book" placeholder="MH 02 AB 1234" autoCapitalize="characters" autoComplete="off" required maxLength={14} {...bind('rc')} />
              </>}
              <Field label="Anything else we should know? (optional)" className="sm:col-span-2" maxLength={500} {...bind('note')} />
            </section>
            <section className="block-card p-5 sm:p-6">
              <h2 className="text-2xl">Photos of them</h2>
              <p className="mb-4 text-soft">Only an admin can open these. They are deleted as soon as your application is decided, and of the numbers only the last four characters are kept.</p>
              <ul className="grid gap-3 sm:grid-cols-2">{wanted.map(([kind, label, note]) => <PaperPhoto key={kind} kind={kind} label={label} note={note} done={here(kind)} onDone={got} />)}</ul>
            </section>
            {send.error && <Notice tone="error">{send.error}</Notice>}
            <Button type="submit" variant="primary" className="justify-self-start" busy={send.busy} disabled={!wanted.every(([kind]) => here(kind))}>Send application</Button>
          </>}
        </form>
      )}
    </div>
  );
}
