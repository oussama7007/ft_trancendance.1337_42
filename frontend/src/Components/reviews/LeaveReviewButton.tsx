import { useState } from 'react';
import ReviewModal from './ReviewModal';
import { translations } from '../../translations';
import type { Language } from '../../types';
import type { ReviewRole } from '../../services/reviewService';
import { Button } from '@/components/ui/button';

interface LeaveReviewButtonProps
{
  profileName: string;
  role: ReviewRole;
  lang: Language;
  onSubmit: (rating: number, comment: string) => Promise<void>;
}

// opens the review popup
export default function LeaveReviewButton({ profileName, role, lang, onSubmit }: LeaveReviewButtonProps)
{
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="h-14 w-full rounded-[18px] px-7 text-[17px] font-bold shadow-lg shadow-irent-accent/35 sm:w-auto"
      >
        {translations[lang].reviews.leaveReview}
      </Button>
      {open && (<ReviewModal profileName={profileName} role={role} lang={lang} onSubmit={onSubmit} onClose={() => setOpen(false)} />)}
    </>
  );
}
