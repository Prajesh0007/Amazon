import { useState } from 'react';
import TwoStep from '../components/TwoStep';
import { Link, useGo } from '../components/Link';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import AddressFields from '../components/AddressFields';
import { Button, Dialog, Field, Notice, PageHead } from '../components/ui';
import { saveFile } from '../lib/csv';
import { day, dayAndTime } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';
import useAppStore from '../store/useAppStore';
import useAuthStore from '../store/useAuthStore';

const ROLE_WORDS = { user: 'Customer', seller: 'Seller', captain: 'Captain', admin: 'Admin' };
const onSubmit = (action) => (event) => {
  event.preventDefault();
  action.run();
};

function Details({ user }) {
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '' });
  const save = useAction(async () => {
    await useAuthStore.getState().updateProfile(form);
    toast.success('Details saved');
  });
  return (
    <form className="block-card grid gap-4 p-5 sm:p-6" onSubmit={onSubmit(save)}>
      <h2 className="text-2xl">Your details</h2>
      <Field label="Name" autoComplete="name" required minLength={2} maxLength={60} value={form.name} error={save.fields.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <Field label="Phone" type="tel" autoComplete="tel" maxLength={20} hint="Shown only to the captain who takes your booking" value={form.phone} error={save.fields.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      {save.error && !Object.keys(save.fields).length && <Notice tone="error">{save.error}</Notice>}
      <Button type="submit" busy={save.busy} className="justify-self-start">Save details</Button>
    </form>
  );
}

function Address({ user }) {
  const [address, setAddress] = useState(user.address || {});
  const save = useAction(async () => {
    await useAuthStore.getState().updateProfile({ address: { address: address.address, city: address.city, postalCode: address.postalCode } });
    toast.success('Address saved');
  });
  return (
    <form className="block-card grid gap-4 p-5 sm:p-6" onSubmit={onSubmit(save)}>
      <h2 className="text-2xl">Delivery address</h2>
      <AddressFields value={address} onChange={setAddress} errors={save.fields} prefix="address." />
      {save.error && !Object.keys(save.fields).length && <Notice tone="error">{save.error}</Notice>}
      <Button type="submit" busy={save.busy} className="justify-self-start">Save address</Button>
    </form>
  );
}

function Password() {
  const [form, setForm] = useState({ current: '', next: '' });
  const save = useAction(async () => {
    await useAuthStore.getState().changePassword(form.current, form.next);
    setForm({ current: '', next: '' });
    toast.success('Password changed. Other devices are signed out.');
  });
  return (
    <form className="block-card grid content-start gap-4 p-5 sm:p-6" onSubmit={onSubmit(save)}>
      <h2 className="text-2xl">Password</h2>
      <Field label="Current password" type="password" autoComplete="current-password" required maxLength={72} value={form.current} error={save.fields.currentPassword} onChange={(e) => setForm({ ...form, current: e.target.value })} />
      <Field label="New password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters" value={form.next} error={save.fields.newPassword} onChange={(e) => setForm({ ...form, next: e.target.value })} />
      {save.error && !Object.keys(save.fields).length && <Notice tone="error">{save.error}</Notice>}
      <Button type="submit" busy={save.busy} className="justify-self-start">Change password</Button>
    </form>
  );
}

function AddressBook({ addresses }) {
  const [adding, setAdding] = useState(null);
  const { addAddress, removeAddress } = useAuthStore.getState();
  const save = useAction(async () => {
    await addAddress(adding);
    setAdding(null);
    toast.success('Address added');
  });
  const remove = useAction(removeAddress);
  return (
    <section className="block-card grid content-start gap-3 p-5 sm:p-6">
      <h2 className="text-2xl">Other addresses</h2>
      {!addresses.length && !adding && <p className="text-soft">Keep your office or family here, and choose between them at checkout.</p>}
      <ul className="divide-y">{addresses.map((entry) => <li key={entry._id} className="flex items-start justify-between gap-4 py-2.5"><span className="min-w-0 wrap-anywhere"><strong>{entry.label}</strong><span className="block text-soft">{entry.address}, {entry.city} {entry.postalCode}</span></span><Button hold small busy={remove.busy} onClick={() => remove.run(entry._id)}>Remove<span className="sr-only"> {entry.label}</span></Button></li>)}</ul>
      {adding ? (
        <form className="grid gap-4" onSubmit={onSubmit(save)}>
          <Field label="Name for it" placeholder="Office" required minLength={2} maxLength={30} value={adding.label} error={save.fields.label} onChange={(event) => setAdding({ ...adding, label: event.target.value })} />
          <AddressFields value={adding} onChange={setAdding} errors={save.fields} />
          {save.error && !Object.keys(save.fields).length && <Notice tone="error">{save.error}</Notice>}
          <div className="flex gap-3"><Button type="submit" variant="primary" busy={save.busy}>Add address</Button><Button onClick={() => setAdding(null)}>Cancel</Button></div>
        </form>
      ) : addresses.length < 5 && <Button className="justify-self-start" onClick={() => setAdding({ label: '' })}>Add an address</Button>}
    </section>
  );
}

/** "Chrome on Windows" from the long text a browser sends. */
const deviceName = (agent = '') => {
  const app = [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['Firefox/', 'Firefox'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']].find(([mark]) => agent.includes(mark))?.[1] || 'A browser';
  const on = [['Android', 'Android'], ['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Windows', 'Windows'], ['Mac OS', 'Mac'], ['Linux', 'Linux']].find(([mark]) => agent.includes(mark))?.[1];
  return on ? `${app} on ${on}` : app;
};

function Devices({ children }) {
  const { data, reload } = useApi('/auth/sessions');
  const end = useAction(async (id) => {
    await api.delete(`/auth/sessions/${id}`);
    toast('That device will be signed out within 15 minutes');
    reload();
  });
  return (
    <section className="block-card p-5 sm:p-6">
      <h2 className="mb-1 text-2xl">Where you are signed in</h2>
      <ul className="mb-4 divide-y">{data?.map((device) => <li key={device.id} className="flex items-center justify-between gap-4 py-2.5"><span><strong>{deviceName(device.userAgent)}</strong><span className="block text-soft">{device.here ? 'This device' : `Last used ${dayAndTime(device.lastSeen)}`}</span></span>{!device.here && <Button small busy={end.busy} onClick={() => end.run(device.id)}>Sign out</Button>}</li>)}</ul>
      {children}
    </section>
  );
}

function ConfirmEmail({ user }) {
  const canMail = useAppStore((state) => state.health?.email);
  const send = useAction(async () => {
    await api.post('/auth/verify/send');
    toast.success(`Sent to ${user.email}`);
  });
  if (!canMail || user.emailVerified) return null;
  return <Notice><p>Your email is not confirmed yet. Until it is, we cannot send you order news.</p><Button small className="mt-2" busy={send.busy} onClick={send.run}>Send me the link</Button>{send.error && <p className="mt-2">{send.error}</p>}</Notice>;
}

function YourData() {
  const [leaving, setLeaving] = useState(false);
  const [password, setPassword] = useState('');
  const navigate = useGo();
  const save = useAction(async () => saveFile('my-town-data.json', (await api.get('/auth/export', { responseType: 'blob' })).data));
  const remove = useAction(async () => {
    await api.post('/auth/delete', { password });
    await useAuthStore.getState().signOut();
    toast('Your account is deleted');
    navigate('/');
  });
  return (
    <section className="block-card p-5 sm:p-6">
      <h2 className="mb-1 text-2xl">Your data</h2>
      <p className="mb-4 text-soft">Take a copy of everything we keep about you, or delete your account.</p>
      <div className="flex flex-wrap gap-3"><Button busy={save.busy} onClick={save.run}>Download my data</Button><Button onClick={() => setLeaving(true)}>Delete my account</Button></div>
      {save.error && <Notice tone="error" className="mt-3">{save.error}</Notice>}
      {leaving && (
        <Dialog title="Delete your account?" onClose={() => setLeaving(false)}>
          <form className="grid gap-4" onSubmit={onSubmit(remove)}>
            <p>Your name, addresses, lists, points, prescriptions and messages are removed for good. This cannot be undone.</p>
            <Field label="Your password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
            {remove.error && <Notice tone="error">{remove.error}</Notice>}
            <div className="flex flex-wrap gap-3"><Button hold type="submit" variant="danger" busy={remove.busy}>Delete for good</Button><Button onClick={() => setLeaving(false)}>Keep my account</Button></div>
          </form>
        </Dialog>
      )}
    </section>
  );
}

function PhoneCode() {
  const [open, setOpen] = useState(false);
  return (
    <section className="block-card p-5 sm:p-6">
      {open ? <TwoStep again onDone={() => setOpen(false)} /> : <><h2 className="mb-1 text-2xl">Sign-in code</h2><p className="mb-4 text-soft">Your phone is connected. New phone, or no backup codes left?</p><Button onClick={() => setOpen(true)}>Move to a new phone</Button></>}
    </section>
  );
}

export default function Profile() {
  useTitle('Profile and password');
  const user = useAuthStore((state) => state.user);
  const navigate = useGo();
  const leave = useAction(async () => {
    await useAuthStore.getState().signOutEverywhere();
    navigate('/');
  });
  return (
    <div className="wrap max-w-5xl py-8">
      <PageHead title={user.name} scene={{ scene: 'door' }}>{user.email}. {ROLE_WORDS[user.role]} since {day(user.createdAt)}.</PageHead>
      <div className="arrives grid items-start gap-6 md:grid-cols-2">
        <Details user={user} />
        <Address user={user} />
        <AddressBook addresses={user.addresses || []} />
        <Password />
        <div className="grid content-start gap-6">
          <ConfirmEmail user={user} />
          {user.twoStep && user.role === 'admin' && <PhoneCode />}
          <Devices>
            <p className="mb-4 text-soft">Lost a phone or used a shared computer? Sign out of every browser, including this one.</p>
            {leave.error && <Notice tone="error" className="mb-3">{leave.error}</Notice>}
            <Button hold busy={leave.busy} onClick={leave.run}>Sign out everywhere</Button>
          </Devices>
          <YourData />
          {user.role === 'user' && (
            <section className="block-card p-5 sm:p-6">
              <h2 className="mb-1 text-2xl">Work with us</h2>
              <p className="text-soft"><Link to="/business" className="link">Run a shop or restaurant</Link>, or <Link to="/partners" className="link">deliver and drive</Link>.</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
