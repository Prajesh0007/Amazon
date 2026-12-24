import { useState } from 'react';
import api from '../api/apiClient';
import { dayAndTime } from '../lib/format';
import { useAction } from '../lib/hooks';
import { Button, Field, Notice } from './ui';

/** What was said, with this person's own words on the right. `names` says who the others are. */
export const Bubbles = ({ messages, side, names }) => (
  <ol className="grid gap-2">
    {messages.map((message, i) => (
      <li key={i} className={`max-w-[34rem] rounded-[12px] px-4 py-2.5 wrap-anywhere ${message.from === side ? 'justify-self-end bg-hue text-paper' : 'stage justify-self-start'}`}>
        <p className="whitespace-pre-line" translate="no">{message.text}</p>
        <p className="text-base opacity-80">{message.from === side ? 'You' : names[message.from]}, {dayAndTime(message.at)}</p>
      </li>
    ))}
  </ol>
);

/** One conversation with the help desk, seen from either side. */
export default function Conversation({ ticket, side, title, onChange }) {
  const [text, setText] = useState('');
  const send = useAction(async () => {
    await api.post(`/help/${ticket._id}/messages`, { text });
    setText('');
    onChange();
  });
  const close = useAction(async () => {
    await api.post(`/help/${ticket._id}/close`);
    onChange();
  });
  return (
    <article className="block-card p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="text-2xl wrap-anywhere">{ticket.subject}</h2>{title}</div>
        {ticket.open ? <Button small busy={close.busy} onClick={close.run}>Mark as solved</Button> : <span className="font-semibold text-leaf">Solved</span>}
      </div>
      <Bubbles messages={ticket.messages} side={side} names={{ team: 'Help desk', customer: 'Customer' }} />
      <form className="mt-4 flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); send.run(); }}>
        <Field className="min-w-0 flex-1" label="Reply" required minLength={2} maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} />
        <Button type="submit" variant="primary" busy={send.busy}>Send</Button>
      </form>
      {(send.error || close.error) && <Notice tone="error" className="mt-3">{send.error || close.error}</Notice>}
    </article>
  );
}
