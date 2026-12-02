import { useState } from 'react';
import StarRating from './StarRating';
import { translations } from '../../translations';
import type { Language } from '../../types';
import type { ReviewRole } from '../../services/reviewService';
import { Alert } from '@/Components/ui/alert';
import { Avatar } from '@/Components/ui/avatar';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Dialog } from '@/Components/ui/dialog';
import { Label } from '@/Components/ui/label';
import { Textarea } from '@/Components/ui/textarea';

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
  const [error, setError] = useState('');

  const t = translations[lang].reviews;
  const canSend = rating > 0 && comment.trim() !== '' && !sending;
  const asRole = { owner: t.asOwner, tenant: t.asTenant, roommate: t.asRoommate };
  const placeholders = { owner: t.placeholderOwner, tenant: t.placeholderTenant, roommate: t.placeholderRoommate };
  const tabs = { owner: t.tabOwner, tenant: t.tabTenant, roommate: t.tabRoommate };
  const willAppear = t.willAppear.replace('{name}', profileName).replace('{tab}', tabs[role]);

  // sends the review and closes
  async function handleSubmit()
  {
    setSending(true);
    setError('');
    try
    {
      await onSubmit(rating, comment.trim());
      onClose();
    }
    catch (err)
    {
      setError((err as { status?: number }).status === 409 ? t.alreadyReviewed : t.submitError);
      setSending(false);
    }
  }

  return (
    <Dialog open title={t.leaveReview} closeLabel={t.close} onClose={onClose}>
      <div className="flex items-center gap-4 rounded-2xl bg-irent-background p-4">
        <Avatar
          alt={profileName}
          fallback={profileName.charAt(0).toUpperCase()}
          className="h-12 w-12 bg-irent-border text-xl text-irent-text"
        />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-lg font-bold text-irent-text">{t.rateName.replace('{name}', profileName)}</span>
          <Badge className="rounded-full text-[13px] font-bold text-irent-accent-dark">{asRole[role]}</Badge>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-center gap-3">
        <StarRating value={rating} size={40} lang={lang} onChange={setRating} />
        <p className="text-[15px] text-irent-muted">{t.tapToRate}</p>
      </div>

      <Label htmlFor="review-comment" className="mt-6 text-base font-bold text-irent-text">{t.yourFeedback}</Label>
      <Textarea
        id="review-comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={500}
        rows={4}
        placeholder={placeholders[role].replace('{name}', profileName)}
        className="mt-3 resize-none bg-irent-background text-base"
      />
      <p className="mt-2 text-end text-[13px] text-irent-muted"><span dir="ltr">{comment.length} / 500</span></p>

      <p className="mt-4 text-[13px] text-irent-muted">{willAppear}</p>
      {error && <Alert variant="danger" className="mt-3">{error}</Alert>}

      <div className="mt-5 flex gap-3">
        <Button variant="outline" size="lg" onClick={onClose} className="flex-1 sm:flex-none">
          {t.cancel}
        </Button>
        <Button size="lg" onClick={handleSubmit} disabled={!canSend} className="flex-1 shadow-lg shadow-irent-accent/35 sm:flex-none">
          {sending ? t.sending : t.submit}
        </Button>
      </div>
    </Dialog>
  );
}
