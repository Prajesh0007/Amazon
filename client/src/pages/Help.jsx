import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import Conversation from '../components/Conversation';
import { Button, Field, Loading, Notice, PageHead } from '../components/ui';
import { shortId } from '../lib/format';
import { useAction, useApi, useInterval, useTitle } from '../lib/hooks';

const ANSWERS = [
  ['How do I cancel?', 'Open the order or booking and choose Cancel. Orders can be cancelled until they go out for delivery, stays until the day their page says. If your captain sets off and does not turn up, you can cancel after ten minutes.'],
  ['How do returns work?', 'Things from the shopping centre can go back within 7 days. Open the order and choose Return it.'],
  ['What are town points?', 'You get one point for every ₹50 you spend, once it is delivered or done. A point is worth ₹1 and can pay for up to half of your items.'],
  ['How do I pay?', 'In cash, when your order arrives or the job is done.'],
];

export default function Help() {
  useTitle('Help');
  const [params, setParams] = useSearchParams();
  const order = params.get('order') || undefined;
  const { data, error, reload } = useApi('/help');
  useInterval(reload, 20_000);
  const [form, setForm] = useState({ subject: order ? `Order ${shortId(order)}` : '', text: '' });
  const ask = useAction(async () => {
    await api.post('/help', { ...form, order });
    toast.success('Sent. We answer here, and under the bell.');
    setForm({ subject: '', text: '' });
    setParams({}, { replace: true, preventScrollReset: true });
    reload();
  });
  return (
    <div className="wrap max-w-5xl py-8">
      <PageHead title="How can we help?" scene={{ scene: 'hub', id: 'HomeService' }}>Look for a quick answer, or write to us.</PageHead>
      <div className="grid items-start gap-6 md:grid-cols-2">
        <section className="arrives grid gap-3">
          {ANSWERS.map(([question, answer]) => <details key={question} className="block-card px-5 py-3.5"><summary className="font-semibold">{question}</summary><p className="mt-2 text-soft">{answer}</p></details>)}
        </section>
        <form className="block-card grid gap-4 p-5" onSubmit={(event) => { event.preventDefault(); ask.run(); }}>
          <h2 className="text-2xl">Write to us</h2>
          <Field label="What is it about?" required minLength={3} maxLength={80} value={form.subject} error={ask.fields.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} />
          <Field label="Tell us more" error={ask.fields.text}>
            {(control) => <textarea {...control} className="input" required minLength={2} maxLength={1000} value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} />}
          </Field>
          {ask.error && !Object.keys(ask.fields).length && <Notice tone="error">{ask.error}</Notice>}
          <Button type="submit" variant="primary" busy={ask.busy} className="justify-self-start">Send</Button>
        </form>
      </div>
      <section className="mt-10 grid gap-4">
        {data?.length > 0 && <h2 className="text-3xl">Your conversations</h2>}
        {!data && !error && <Loading />}
        {error && !data && <Notice tone="error">{error}</Notice>}
        {data?.map((ticket) => <Conversation key={ticket._id} ticket={ticket} side="customer" onChange={reload} />)}
      </section>
    </div>
  );
}
