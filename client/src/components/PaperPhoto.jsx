import { useRef } from 'react';
import { Camera, Check } from 'lucide-react';
import api from '../api/apiClient';
import { useAction } from '../lib/hooks';
import { shrinkPicture } from '../lib/picture';
import { Button, Notice } from './ui';

/** Sends one photo of a document. It is never shown again here, only that it has arrived. */
export default function PaperPhoto({ kind, label, note, done, onDone }) {
  const input = useRef(null);
  const send = useAction(async (file) => {
    const picture = await shrinkPicture(file, 1600).catch(() => { throw Object.assign(new Error(), { response: { data: { message: 'That file could not be opened as a picture.' } } }); });
    await api.put(`/applications/papers/${kind}`, picture, { headers: { 'Content-Type': picture.type } });
    onDone(kind);
  });
  return (
    <li className={`rounded-[14px] border p-4 ${done ? 'border-leaf' : ''}`}>
      <p className="flex items-center gap-2 font-semibold">{done && <Check size={19} className="text-leaf" aria-hidden="true" />}{label}</p>
      <p className="mb-3 text-soft">{done ? 'Received' : note}</p>
      <input ref={input} type="file" accept="image/*" className="sr-only" aria-label={label} onChange={(event) => { const [file] = event.target.files; event.target.value = ''; if (file) send.run(file); }} />
      <Button small busy={send.busy} onClick={() => input.current.click()}><Camera size={17} aria-hidden="true" /> {done ? 'Send another' : 'Add photo'}</Button>
      {send.error && <Notice tone="error" className="mt-2">{send.error}</Notice>}
    </li>
  );
}
