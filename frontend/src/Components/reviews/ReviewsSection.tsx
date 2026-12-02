import { useReviews } from '../../hooks/useReviews';
import { translations } from '../../translations';
import type { Language } from '../../types';
import RatingSummary from './RatingSummary';
import ReviewTabs from './ReviewTabs';
import ReviewCard from './ReviewCard';
import LeaveReviewButton from './LeaveReviewButton';
import { Alert } from '@/Components/ui/alert';
import { Card } from '@/Components/ui/card';

interface ReviewsSectionProps
{
  profileUserId: number;
  profileName: string;
  lang: Language;
  currentUserId?: number;
}

// reviews part of the profile page
export default function ReviewsSection({ profileUserId, profileName, lang, currentUserId }: ReviewsSectionProps)
{
  const { tab, setTab, result, error, reviewRole, submit } = useReviews(profileUserId, currentUserId);
  const t = translations[lang].reviews;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {result && <RatingSummary average={result.summary.average} count={result.summary.count} lang={lang} />}

      <Card className="min-w-0 gap-0 rounded-[28px] border-0 p-0 shadow-irent-primary/10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-irent-border px-5 py-6 sm:px-10 sm:py-8">
          <div className="flex items-center gap-4">
            <h2 className="text-[28px] font-extrabold text-irent-text sm:text-[34px]">{t.title}</h2>
            {result && (
              <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-irent-background px-2 text-sm font-bold text-irent-text">
                {result.counts.all}
              </span>
            )}
          </div>
          {reviewRole && <LeaveReviewButton profileName={profileName} role={reviewRole} lang={lang} onSubmit={submit} />}
        </div>

        <div className="flex flex-col gap-4 px-4 py-5 sm:gap-6 sm:px-10 sm:py-7">
          {result && <ReviewTabs tab={tab} counts={result.counts} lang={lang} onChange={setTab} />}

          {error && <Alert variant="danger">{t.loadError}</Alert>}
          {!result && !error && <p className="text-irent-muted">{t.loading}</p>}
          {result && result.reviews.length === 0 && <p className="py-6 text-center text-irent-muted">{t.empty}</p>}

          {result?.reviews.map((review) => <ReviewCard key={review.id} review={review} lang={lang} />)}
        </div>
      </Card>
    </div>
  );
}
