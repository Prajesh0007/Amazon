import api from '../api/apiClient';
import { useAction } from '../lib/hooks';
import useAppStore from '../store/useAppStore';
import useAuthStore from '../store/useAuthStore';
import { useState } from 'react';
import { Button, Notice } from './ui';

const Points = ({ title, items }) =>
  items.length > 0 && (
    <div>
      <h4 className="font-semibold">{title}</h4>
      <ul className="list-disc pl-5 text-soft">{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );

/** Only offered when the server really has a language model and there is enough to summarise. */
export default function AIReviewSummarizer({ productId, total }) {
  const available = useAppStore((state) => state.health?.aiWriting);
  const user = useAuthStore((state) => state.user);
  const [summary, setSummary] = useState(null);
  const ask = useAction(async () => setSummary((await api.post(`/ai/summarize/${productId}`)).data));
  if (!available || !user || total < 3) return null;
  return (
    <div className="block-card mt-5 p-4">
      <h3 className="text-lg">The short version</h3>
      {summary ? (
        <div className="mt-2 grid gap-3">
          <p>{summary.summary}</p>
          <Points title="People liked" items={summary.pros} />
          <Points title="People did not like" items={summary.cons} />
          <p className="text-soft">Written by AI from the reviews on this page.</p>
        </div>
      ) : (
        <Button small className="mt-2" busy={ask.busy} onClick={ask.run}>Summarise {total} reviews</Button>
      )}
      {ask.error && <Notice tone="error" className="mt-3">{ask.error}</Notice>}
    </div>
  );
}
