import { useState } from 'react';
import { X } from 'lucide-react';
import StarRating from './StarRating';
import { translations } from '../../translations';
import type { Language } from '../../types';
import type { ReviewRole } from '../../services/reviewService';

interface ReviewModalProps
{
  profileName: string;
  role: ReviewRole;
  lang: Language;
  onSubmit: (rating: number, comment: string) => Promise<void>;
  onClose: () => void;
}

// the review popup
export default function ReviewModal({ profileName, role, lang, onSubmit, onClose }: ReviewModalProps)
{
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);

  const t = translations[lang].reviews;
  const canSend = rating > 0 && comment.trim() !== '' && !sending;
  const isOwner = role === 'owner';
  const placeholder = (isOwner ? t.placeholderOwner : t.placeholderRoommate).replace('{name}', profileName);
  const willAppear = t.willAppear
    .replace('{name}', profileName)
    .replace('{tab}', isOwner ? t.tabOwner : t.tabRoommate);

  // sends the review and closes
  async function handleSubmit()
  {
    setSending(true);
    setError(false);
    try
    {
      await onSubmit(rating, comment.trim());
      onClose();
    }
    catch
    {
      setError(true);
      setSending(false);
    }
  }

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-irent-primary/35 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-full w-full max-w-140 overflow-y-auto rounded-[28px] bg-irent-surface p-6 shadow-2xl shadow-irent-primary/25 sm:rounded-4xl sm:p-9"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="review-modal-title" className="text-2xl font-extrabold text-irent-text sm:text-[28px]">{t.leaveReview}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-irent-background text-irent-text hover:bg-irent-border"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-6 flex items-center gap-4 rounded-[20px] bg-irent-background p-4 sm:mt-7 sm:p-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-irent-border text-xl font-bold text-irent-text sm:h-14 sm:w-14">
            {profileName.charAt(0).toUpperCase()}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-lg font-bold text-irent-text sm:text-xl">{t.rateName.replace('{name}', profileName)}</span>
            <span className="rounded-full bg-irent-accent-soft px-3 py-1 text-[13px] font-bold text-irent-accent-dark">
              {isOwner ? t.asOwner : t.asRoommate}
            </span>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center gap-3 sm:mt-9">
          <StarRating value={rating} size={40} lang={lang} onChange={setRating} />
          <p className="text-[15px] text-irent-muted">{t.tapToRate}</p>
        </div>

        <label htmlFor="review-comment" className="mt-7 block text-[17px] font-bold text-irent-text sm:mt-8">{t.yourFeedback}</label>
        <textarea
          id="review-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={500}
          rows={4}
          placeholder={placeholder}
          className="mt-3 w-full resize-none rounded-[18px] border border-irent-border bg-irent-background p-4 text-[16px] text-irent-text outline-none placeholder:text-irent-muted focus:border-irent-accent"
        />
        <p className="mt-2 text-end text-[13px] text-irent-muted"><span dir="ltr">{comment.length} / 500</span></p>

        <p className="mt-5 text-[13px] text-irent-muted sm:mt-6">{willAppear}</p>
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{t.submitError}</p>}

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-[18px] border border-irent-border px-7 py-4 text-[17px] font-bold text-irent-text hover:bg-irent-background sm:flex-none"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSend}
            className="flex-1 rounded-[18px] bg-irent-accent px-7 py-4 text-[17px] font-bold text-irent-surface shadow-lg shadow-irent-accent/35 transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
          >
            {sending ? t.sending : t.submit}
          </button>
        </div>
      </div>
    </div>
  );
}
