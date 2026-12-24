import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { useAction, useApi } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import RemoveButton from './RemoveButton';
import SignInGate from './SignInGate';
import { Button, Field, Notice } from './ui';

function Answer({ productId, question, onDone }) {
  const [text, setText] = useState('');
  const send = useAction(async () => {
    await api.put(`/products/${productId}/questions/${question._id}`, { answer: text });
    toast.success('Answer posted');
    onDone();
  });
  return (
    <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); send.run(); }}>
      <Field className="min-w-60 flex-1" label="Your answer" value={text} minLength={2} maxLength={1000} required onChange={(event) => setText(event.target.value)} error={send.error} />
      <Button type="submit" small busy={send.busy}>Post answer</Button>
    </form>
  );
}

export default function QuestionSection({ product }) {
  const user = useAuthStore((state) => state.user);
  const { data, reload } = useApi(`/products/${product._id}/questions`);
  const [text, setText] = useState('');
  const ask = useAction(async () => {
    await api.post(`/products/${product._id}/questions`, { question: text });
    setText('');
    toast.success('Question sent to the seller');
    reload();
  });
  const mayAnswer = user && (user.role === 'admin' || (user.role === 'seller' && product.seller?.id === user._id));

  return (
    <section aria-labelledby="questions">
      <h2 id="questions" className="mb-4 text-3xl">Questions</h2>
      <SignInGate action="ask a question">
        <form className="mb-6 flex max-w-2xl flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); ask.run(); }}>
          <Field className="min-w-60 flex-1" label="Ask the seller" placeholder="Does it come with a cable?" value={text} minLength={5} maxLength={500} required onChange={(event) => setText(event.target.value)} error={ask.fields.question} />
          <Button type="submit" busy={ask.busy} disabled={text.trim().length < 5}>Send question</Button>
        </form>
      </SignInGate>
      {ask.error && !ask.fields.question && <Notice tone="error" className="mb-4">{ask.error}</Notice>}
      {data?.length === 0 && <p className="mt-3 text-soft">No questions yet.</p>}
      <ul className="mt-4 grid max-w-3xl gap-4">
        {data?.map((question) => (
          <li key={question._id} className="border-t pt-3 [overflow-wrap:anywhere]">
            <p className="font-semibold">{question.question}</p>
            <RemoveButton path={`questions/${question._id}`} what="question" onDone={reload} />
            {question.answer ? <p className="mt-1">{question.answer} <span className="text-soft">Answered by {question.answeredBy}</span></p> : mayAnswer ? <Answer productId={product._id} question={question} onDone={reload} /> : <p className="mt-1 text-soft">Waiting for an answer.</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
