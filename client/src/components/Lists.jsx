import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { inr, plural } from '../lib/format';
import { useAction, useApi } from '../lib/hooks';
import { linePrice } from '../lib/price';
import useAuthStore from '../store/useAuthStore';
import useCartStore, { toLines } from '../store/useCartStore';
import { Button, Field, Notice } from './ui';

/** The lists this person saved, each added to the cart with one press. */
export function SavedLists() {
  const user = useAuthStore((state) => state.user);
  const { data, setData } = useApi(user ? '/cart/lists' : null);
  const remove = useAction(async (id) => setData((await api.delete(`/cart/lists/${id}`)).data));
  if (!user || !data?.length) return null;
  const addAll = ({ name, items }) => {
    const ready = items.filter(({ product }) => product.stock > 0);
    ready.forEach(({ product, qty, choice }) => useCartStore.getState().add(product, qty, choice));
    toast.success(ready.length === items.length ? `${name} is in your cart` : `Added ${ready.length} of ${items.length}. The rest are sold out.`);
  };
  return (
    <section className="wrap mt-8">
      <h2 className="mb-3 text-3xl">Your lists</h2>
      <ul className="roll grid gap-3 md:grid-cols-3">
        {data.map((list) => (
          <li key={list._id} className="block-card flex flex-col p-4">
            <h3 className="text-xl">{list.name}</h3>
            <p className="mb-3 text-soft">{list.items.map(({ product }) => product.name.split(',')[0]).join(', ')}</p>
            <div className="mt-auto flex flex-wrap gap-2"><Button small variant="primary" onClick={() => addAll(list)}>Add {plural(list.items.length, 'item')} for {inr(list.items.reduce((sum, item) => sum + item.qty * linePrice(item), 0))}</Button><Button hold small busy={remove.busy} onClick={() => remove.run(list._id)}>Remove<span className="sr-only"> the list {list.name}</span></Button></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Keeps what is in the cart as a list for next time. */
export function SaveAsList() {
  const user = useAuthStore((state) => state.user);
  const items = useCartStore((state) => state.items);
  const [name, setName] = useState('');
  const save = useAction(async () => {
    await api.post('/cart/lists', { name, items: toLines(items) });
    toast.success(`${name} is saved. Find it on the grocery page.`);
    setName('');
  });
  if (!user) return null;
  return (
    <form className="grid gap-2 border-t pt-4" onSubmit={(event) => { event.preventDefault(); save.run(); }}>
      <div className="flex items-end gap-2">
        <Field className="min-w-0 flex-1" label="Save this cart as a list" placeholder="Every Sunday" minLength={2} maxLength={40} required value={name} onChange={(event) => setName(event.target.value)} />
        <Button type="submit" busy={save.busy}>Save</Button>
      </div>
      {save.error && <Notice tone="error">{save.error}</Notice>}
    </form>
  );
}
