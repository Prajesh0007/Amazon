import { useRef } from 'react';
import { ImagePlus, X } from 'lucide-react';
import api from '../api/apiClient';
import { photoAt } from '../lib/format';
import { useAction } from '../lib/hooks';
import { shrinkPicture } from '../lib/picture';
import { Button, Notice, Photo } from './ui';

/** Pictures from this device, uploaded as they are chosen. Gives back their addresses. */
export default function PhotoPicker({ label, note = 'The first one is shown on the card.', value, onChange, max = 6, error }) {
  const input = useRef(null);
  const add = useAction(async (files) => {
    const added = [];
    try {
      for (const file of files.slice(0, max - value.length)) {
        const picture = await shrinkPicture(file, 1200).catch(() => { throw Object.assign(new Error(), { response: { data: { message: `${file.name} could not be opened as a picture.` } } }); });
        added.push((await api.post('/photos', picture, { headers: { 'Content-Type': picture.type } })).data.url);
      }
    } finally {
      if (added.length) onChange([...value, ...added]);
    }
  });
  return (
    <fieldset className="col-span-full">
      <legend className="mb-1.5 font-semibold">{label}</legend>
      <ul className="flex flex-wrap gap-3">
        {value.map((url, i) => (
          <li key={url} className="relative">
            <Photo src={photoAt(url, 200)} className="size-24 rounded-[10px]" />
            <button type="button" className="absolute right-1 top-1 grid size-8 place-items-center rounded-full border bg-paper" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(value.filter((other) => other !== url))}><X size={16} aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
      <input ref={input} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => { const files = [...event.target.files]; event.target.value = ''; if (files.length) add.run(files); }} />
      {value.length < max && <Button small busy={add.busy} className="mt-3" onClick={() => input.current.click()}><ImagePlus size={18} aria-hidden="true" /> Add photos</Button>}
      <p className="mt-1.5 text-soft">Up to {max}. {note}</p>
      {(add.error || error) && <Notice tone="error" className="mt-2">{add.error || error}</Notice>}
    </fieldset>
  );
}
