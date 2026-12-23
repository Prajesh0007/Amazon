import { useState } from 'react';
import ProductCard from '../components/ProductCard';
import { Button, Dialog, Empty, Field, PageHead, Tabs } from '../components/ui';
import { inr } from '../lib/format';
import { useTitle } from '../lib/hooks';
import useProductStore from '../store/useProductStore';

/** Saved items, sorted into lists the person names themselves. */
export default function Wishlist() {
  useTitle('Saved items');
  const { saved, moveSaved } = useProductStore();
  const [shown, setShown] = useState('all');
  const [moving, setMoving] = useState(null);
  const [name, setName] = useState('');
  const lists = [...new Set(['General', ...saved.map((item) => item.list)])];
  const items = shown === 'all' ? saved : saved.filter((item) => item.list === shown);
  const move = (list) => {
    moveSaved(moving.product._id, list);
    setMoving(null);
    setName('');
  };

  if (!saved.length) {
    return (
      <div className="wrap py-10">
        <Empty title="Nothing saved yet" action={<Button variant="primary" to="/">Go to the town</Button>}>Press the heart on anything you want to come back to: a pair of shoes, a dinner or a houseboat.</Empty>
      </div>
    );
  }
  return (
    <div className="wrap py-8">
      <PageHead title="Saved items" scene={{ scene: 'hub', id: 'Shopping' }}>Things to come back to, in lists you name yourself.</PageHead>
      {lists.length > 1 && <Tabs label="Lists" value={shown} onChange={setShown} tabs={[['all', 'Everything', saved.length], ...lists.map((list) => [list, list, saved.filter((item) => item.list === list).length])]} />}
      {items.length === 0 && <p className="text-soft">This list is empty.</p>}
      <div key={shown} className="grid-cards roll">
        {items.map((item, i) => (
          <div key={item.product._id} className="flex flex-col gap-2">
            <div className="flex-1"><ProductCard product={item.product} place={i} /></div>
            {item.price > item.product.price && <p className="font-semibold text-leaf">{inr(item.price - item.product.price)} less than when you saved it</p>}
            <button type="button" className="link self-start" onClick={() => setMoving(item)}>In {item.list}. Move<span className="sr-only"> {item.product.name}</span></button>
          </div>
        ))}
      </div>
      {moving && (
        <Dialog title="Move to a list" onClose={() => setMoving(null)}>
          <div className="mb-5 flex flex-wrap gap-2">{lists.map((list) => <button key={list} type="button" className="chip" aria-pressed={moving.list === list} onClick={() => move(list)}>{list}</button>)}</div>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); if (name.trim()) move(name.trim()); }}>
            <Field className="min-w-48 flex-1" label="Or start a new list" placeholder="Birthday ideas" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
            <Button type="submit" disabled={!name.trim()}>Create and move</Button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
