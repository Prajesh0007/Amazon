import { useState } from 'react';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { useGo } from '../components/Link';
import { Button, Empty, Field, Loading, Notice, PageHead, Stepper } from '../components/ui';
import { inr } from '../lib/format';
import { useAction, useApi, useInterval, useTitle } from '../lib/hooks';
import { combine, linePrice } from '../lib/price';
import useCartStore from '../store/useCartStore';

const keyOf = (line) => `${line.product._id}|${line.choice}`;

export default function GroupOrder() {
  useTitle('Group order');
  const { code } = useParams();
  const go = useGo();
  const { data, error, reload, setData } = useApi(`/groups/${code}`);
  const menu = useApi('/products', { serviceType: 'Food', limit: 48 });
  const [dish, setDish] = useState('');
  useInterval(reload, data?.open ? 8000 : null);
  const mine = data?.items.filter((line) => line.mine) || [];
  const save = useAction(async (lines) => setData((await api.put(`/groups/${code}/items`, { items: lines.map(({ product, qty, choice }) => ({ product: product._id, qty, choice })) })).data));
  const close = useAction(async () => {
    const { data: all } = await api.post(`/groups/${code}/close`);
    all.items.forEach(({ product, qty, choice }) => useCartStore.getState().add(product, qty, choice));
    go('/checkout?part=food');
  });
  if (error && !data) return <div className="wrap py-10"><Empty title="We cannot open this group order" action={<Button to="/food-hub" variant="primary">See the food</Button>}>{error}</Empty></div>;
  if (!data) return <Loading />;

  // One entry for each dish, or for each way to have it.
  const options = (menu.data?.products || []).filter((p) => p.stock > 0).flatMap((product) => combine(product.choices || []).map((choice) => ({ product, choice })));
  const add = (value) => {
    const line = options.find((option) => keyOf(option) === value);
    if (!line) return;
    setDish('');
    save.run(mine.some((other) => keyOf(other) === value) ? mine.map((other) => (keyOf(other) === value ? { ...other, qty: Math.min(20, other.qty + 1) } : other)) : [...mine, { ...line, qty: 1 }]);
  };
  const change = (line, qty) => save.run(mine.map((other) => (other === line ? { ...other, qty } : other)).filter((other) => other.qty > 0));
  const people = Object.groupBy ? Object.groupBy(data.items, (line) => line.by) : data.items.reduce((all, line) => ({ ...all, [line.by]: [...(all[line.by] || []), line] }), {});
  const sum = (lines) => lines.reduce((total, line) => total + linePrice(line) * line.qty, 0);
  const share = async () => {
    const link = { title: 'Our group order', url: window.location.href };
    if (navigator.share) return navigator.share(link).catch(() => {});
    await navigator.clipboard.writeText(link.url);
    return toast.success('Link copied');
  };
  return (
    <div data-hue="Food" className="wrap py-8">
      <PageHead title={data.isHost ? 'Your group order' : `${data.host}'s group order`} scene={{ scene: 'hub', id: 'Food' }} action={data.open && <Button onClick={share}>Send the link</Button>}>{data.open ? `Everyone adds their own dishes. ${data.isHost ? 'You check out and pay' : `${data.host} checks out and pays`} in cash.` : 'This group order is closed.'}</PageHead>
      <div className="grid items-start gap-6 md:grid-cols-2">
        {data.open && (
          <section className="block-card grid gap-4 p-5">
            <h2 className="text-2xl">Your dishes</h2>
            <ul className="divide-y">{mine.map((line) => <li key={keyOf(line)} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="min-w-0 flex-1 basis-40"><strong>{line.product.name}</strong><span className="block text-soft">{line.choice && `${line.choice}, `}{inr(linePrice(line))}</span></span><Stepper value={line.qty} max={20} onChange={(qty) => change(line, qty)} label={line.product.name} /></li>)}</ul>
            <Field label="Add a dish">{(control) => <select {...control} className="input" value={dish} disabled={save.busy} onChange={(event) => add(event.target.value)}><option value="">Choose from the menu</option>{options.map((option) => <option key={keyOf(option)} value={keyOf(option)}>{option.product.name}{option.choice && `, ${option.choice}`}, {inr(linePrice(option))}</option>)}</select>}</Field>
            {save.error && <Notice tone="error">{save.error}</Notice>}
          </section>
        )}
        <section className="block-card grid gap-4 p-5">
          <h2 className="text-2xl">Everyone's dishes</h2>
          {data.items.length === 0 && <p className="text-soft">Nothing yet. Send the link so friends can add theirs.</p>}
          {Object.entries(people).map(([name, lines]) => <div key={name} className="border-t pt-3"><p className="flex justify-between gap-3 font-semibold"><span>{name}</span><span className="tabular-nums">{inr(sum(lines))}</span></p><p className="text-soft">{lines.map((line) => `${line.qty} × ${line.product.name}${line.choice ? ` (${line.choice})` : ''}`).join(', ')}</p></div>)}
          {data.items.length > 0 && <p className="flex justify-between border-t pt-3 text-xl font-semibold"><span>Before tax and delivery</span><span className="tabular-nums">{inr(sum(data.items))}</span></p>}
          {data.isHost && data.items.length > 0 && <Button variant="primary" busy={close.busy} onClick={close.run}>Close it and check out</Button>}
          {close.error && <Notice tone="error">{close.error}</Notice>}
        </section>
      </div>
    </div>
  );
}
