import { useState } from 'react';
import { Link, useGo } from '../components/Link';
import toast from 'react-hot-toast';
import AddressFields from '../components/AddressFields';
import { Button, Field, Notice, PageHead } from '../components/ui';
import { day } from '../lib/format';
import { useAction, useTitle } from '../lib/hooks';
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
        <Password />
        <div className="grid content-start gap-6">
          <section className="block-card p-5 sm:p-6">
            <h2 className="mb-1 text-2xl">Other devices</h2>
            <p className="mb-4 text-soft">Sign out of every browser, including this one. Useful if you lost a phone or used a shared computer.</p>
            {leave.error && <Notice tone="error" className="mb-3">{leave.error}</Notice>}
            <Button busy={leave.busy} onClick={leave.run}>Sign out everywhere</Button>
          </section>
          {user.role === 'user' && (
            <section className="block-card p-5 sm:p-6">
              <h2 className="mb-1 text-2xl">Work with us</h2>
              <p className="text-soft">Open a shop, or take rides and home visits. <Link to="/partner" className="link">Apply to join</Link></p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
