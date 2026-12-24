import { useState } from 'react';
import api from '../api/apiClient';
import { useAction, useApi, useInterval } from '../lib/hooks';
import { Bubbles } from './Conversation';
import { Button, Dialog, Field, Loading, Notice } from './ui';

/** Messages between a guest and their host. Looks for new ones while it is open. */
export default function StayChat({ booking, onClose }) {
  const path = `/bookings/${booking._id}/messages`;
  const { data, error, reload } = useApi(path);
  const [text, setText] = useState('');
  useInterval(reload, 8000);
  const send = useAction(async () => {
    await api.post(path, { text });
    setText('');
    reload();
  });
  return (
    <Dialog title={booking.serviceName} onClose={onClose}>
      {!data && (error ? <Notice tone="error">{error}</Notice> : <Loading />)}
      {data && (
        <div className="grid gap-4">
          {data.messages.length === 0 && <p className="text-soft">{data.side === 'guest' ? 'Ask about parking, a late arrival or anything else.' : 'Say hello, or tell your guest what to bring.'}</p>}
          <Bubbles messages={data.messages} side={data.side} names={{ guest: 'Guest', host: 'Host' }} />
          <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); send.run(); }}>
            <Field className="min-w-0 flex-1" label="Message" required maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} />
            <Button type="submit" variant="primary" busy={send.busy} disabled={!text.trim()}>Send</Button>
          </form>
          {send.error && <Notice tone="error">{send.error}</Notice>}
        </div>
      )}
    </Dialog>
  );
}
