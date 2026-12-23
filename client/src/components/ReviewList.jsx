import { useState } from 'react';
import { BadgeCheck, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { day } from '../lib/format';
import { useAction, useApi } from '../lib/hooks';
import AIReviewSummarizer from './AIReviewSummarizer';
import RatingBreakdown from './RatingBreakdown';
import SignInGate from './SignInGate';
import { Button, Field, Notice, Skeleton } from './ui';

const WORDS = ['', 'Poor', 'Not great', 'Okay', 'Good', 'Excellent'];

function ReviewForm({ productId, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const send = useAction(async () => {
    await api.post(`/products/${productId}/reviews`, { rating, comment });
    toast.success('Review saved');
    setComment('');
    setRating(0);
    onDone();
  });
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        send.run();
      }}
    >
      <fieldset>
        <legend className="mb-1 font-semibold">Your rating</legend>
        <div className="flex items-center">
          {[1, 2, 3, 4, 5].map((star) => (
            <label key={star} className="cursor-pointer rounded-[8px] p-1.5 has-focus-visible:outline-3 has-focus-visible:outline-hue">
              <input type="radio" name="rating" value={star} checked={rating === star} onChange={() => setRating(star)} className="sr-only" />
              <Star size={28} className={star <= rating ? 'fill-taxi text-[#c48a00]' : 'text-soft'} aria-hidden="true" />
              <span className="sr-only">{star} of 5, {WORDS[star]}</span>
            </label>
          ))}
          <span className="ml-2 text-soft" aria-hidden="true">{WORDS[rating]}</span>
        </div>
      </fieldset>
      <Field label="What was it like?" error={send.fields.comment}>
        {(control) => <textarea {...control} className="input" required minLength={5} maxLength={2000} value={comment} onChange={(event) => setComment(event.target.value)} />}
      </Field>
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
        <ul className="grid gap-5">
          {data.reviews.map((review) => (
            <li key={review._id} className="border-t-[1.5px] pt-4">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <strong>{review.name}</strong>
                <span className="inline-flex" role="img" aria-label={`${review.rating} out of 5`}>{[1, 2, 3, 4, 5].map((star) => <Star key={star} size={16} className={star <= review.rating ? 'fill-taxi text-[#c48a00]' : 'text-line'} aria-hidden="true" />)}</span>
                {review.isVerified && <span className="inline-flex items-center gap-1 font-semibold text-leaf"><BadgeCheck size={17} aria-hidden="true" /> Bought here</span>}
                <span className="text-soft">{day(review.createdAt)}</span>
              </p>
              <p className="prose-width mt-1.5 whitespace-pre-line [overflow-wrap:anywhere]">{review.comment}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
