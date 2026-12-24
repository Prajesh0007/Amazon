import { useState } from 'react';
import { BadgeCheck, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { day } from '../lib/format';
import PhotoPicker from './PhotoPicker';
import RemoveButton from './RemoveButton';
import { useAction, useApi } from '../lib/hooks';
import AIReviewSummarizer from './AIReviewSummarizer';
import RatingBreakdown from './RatingBreakdown';
import SignInGate from './SignInGate';
import { Button, Field, Notice, Skeleton, StarPicker } from './ui';

function ReviewForm({ productId, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [photos, setPhotos] = useState([]);
  const bought = useApi('/orders/received', { product: productId }).data?.received;
  const send = useAction(async () => {
    await api.post(`/products/${productId}/reviews`, { rating, comment, photos });
    toast.success('Review saved');
    setComment('');
    setRating(0);
    setPhotos([]);
    onDone();
  });
  if (!bought) return <p className="text-soft">You can review this once you have received it, stayed there or had the job done.</p>;
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        send.run();
      }}
    >
      <StarPicker value={rating} onChange={setRating} />
      <Field label="What was it like?" error={send.fields.comment}>
        {(control) => <textarea {...control} className="input" required minLength={5} maxLength={2000} value={comment} onChange={(event) => setComment(event.target.value)} />}
      </Field>
      <PhotoPicker label="Your photos (optional)" note="Anyone can see them." max={3} value={photos} onChange={setPhotos} />
      {send.error && !send.fields.comment && <Notice tone="error">{send.error}</Notice>}
      <Button type="submit" busy={send.busy} disabled={!rating || comment.trim().length < 5} className="justify-self-start">Save review</Button>
    </form>
  );
}

export default function ReviewList({ product, onChange }) {
  const { data, error, reload } = useApi(`/products/${product._id}/reviews`);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Skeleton className="h-60" />;
  return (
    <section aria-labelledby="reviews" className="grid gap-8 md:grid-cols-[minmax(16rem,22rem)_1fr]">
      <div>
        <h2 id="reviews" className="mb-4 text-3xl">Reviews</h2>
        <RatingBreakdown breakdown={data.breakdown} total={data.total} />
        <AIReviewSummarizer productId={product._id} total={data.total} />
      </div>
      <div className="grid content-start gap-6">
        <SignInGate action="write a review">
          <ReviewForm productId={product._id} onDone={() => { reload(); onChange(); }} />
        </SignInGate>
        {data.reviews.length === 0 && <p className="text-soft">Nobody has reviewed this yet. Yours would be the first.</p>}
        <ul className="roll grid gap-5">
          {data.reviews.map((review) => (
            <li key={review._id} className="border-t pt-4">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <strong>{review.name}</strong>
                <span className="inline-flex" role="img" aria-label={`${review.rating} out of 5`}>{[1, 2, 3, 4, 5].map((star) => <Star key={star} size={16} className={star <= review.rating ? 'fill-taxi text-[#a98a45]' : 'text-line'} aria-hidden="true" />)}</span>
                {review.isVerified && <span className="inline-flex items-center gap-1 font-semibold text-leaf"><BadgeCheck size={17} aria-hidden="true" /> {{ Stay: 'Stayed here', Ride: 'Took this ride', HomeService: 'Had this done' }[product.serviceType] || 'Bought here'}</span>}
                <span className="text-soft">{day(review.createdAt)}</span>
                <RemoveButton path={`reviews/${review._id}`} what="review" onDone={() => { reload(); onChange(); }} />
              </p>
              <p className="prose-width mt-1.5 whitespace-pre-line [overflow-wrap:anywhere]">{review.comment}</p>
              {review.photos?.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{review.photos.map((url, i) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} loading="lazy" alt={`From ${review.name}, ${i + 1}`} className="size-24 rounded-[10px] object-cover" /></a>)}</div>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
