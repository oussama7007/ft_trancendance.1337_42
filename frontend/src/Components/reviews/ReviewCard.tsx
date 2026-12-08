import { Link } from 'react-router-dom';
import StarRating from './StarRating';
import { translations } from '../../translations';
import type { Language } from '../../types';
import type { Review } from '../../services/reviewService';
import { Avatar } from '@/Components/ui/avatar';
import { getAvatarUrl } from '../../services/profile';
import { Badge } from '@/Components/ui/badge';
import { Card } from '@/Components/ui/card';

const locales = { ar: 'ar-MA', fr: 'fr-FR', en: 'en-US' };

// 2026-07-02 -> Jul 2, 2026
function formatDate(date: string, lang: Language): string
{
  return new Date(date).toLocaleDateString(locales[lang], { month: 'short', day: 'numeric', year: 'numeric' });
}

// one review
export default function ReviewCard({ review, lang }: { review: Review; lang: Language })
{
  const t = translations[lang].reviews;
  const roles = { owner: t.owner, tenant: t.tenant, roommate: t.roommate };
  const link = `/users/${review.reviewer.id}`;

  return (
    <Card className="flex-row gap-3 rounded-[24px] p-4 shadow-irent-primary/5 sm:gap-5 sm:p-7">
      <Link to={link} tabIndex={-1} aria-hidden="true" className="shrink-0">
        <Avatar
          src={getAvatarUrl(review.reviewer.avatarUrl)}
          alt={review.reviewer.name}
          fallback={review.reviewer.name.charAt(0).toUpperCase()}
          className="h-11 w-11 bg-irent-border text-lg text-irent-text sm:h-15 sm:w-15 sm:text-xl"
        />
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link to={link} className="text-lg font-bold text-irent-text hover:text-irent-accent sm:text-xl"><bdi>{review.reviewer.name}</bdi></Link>
            <Badge className="rounded-full py-0.5 text-[13px] font-bold text-irent-accent-dark">
              {roles[review.role]}
            </Badge>
          </div>
          <span className="shrink-0 text-sm text-irent-muted sm:text-[16px]">{formatDate(review.createdAt, lang)}</span>
        </div>

        <p className="mt-1 text-[15px] text-irent-success sm:text-[16px]">{review.listingTitle[lang]}</p>

        <div className="mt-3 flex items-center gap-3">
          <StarRating value={review.rating} />
          <span className="text-[15px] font-bold text-irent-text">{review.rating.toFixed(1)}</span>
        </div>

        <p dir="auto" className="mt-4 break-words text-[15px] leading-relaxed text-irent-text sm:text-[17px]">{review.comment}</p>
      </div>
    </Card>
  );
}
