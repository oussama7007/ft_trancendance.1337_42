import StarRating from './StarRating';
import { translations } from '../../translations';
import type { Language } from '../../types';
import { Card } from '@/components/ui/card';

interface RatingSummaryProps
{
  average: number;
  count: number;
  lang: Language;
}

// overall rating card
export default function RatingSummary({ average, count, lang }: RatingSummaryProps)
{
  const t = translations[lang].reviews;

  return (
    <Card className="rounded-[28px] border-0 p-6 shadow-irent-primary/10 sm:p-9">
      <h3 className="text-lg font-bold text-irent-text sm:text-xl">{t.overallRating}</h3>
      <div className="flex items-center gap-4">
        <span className="text-5xl font-extrabold tracking-tight text-irent-text sm:text-6xl">{average.toFixed(1)}</span>
        <div>
          <StarRating value={average} size={20} />
          <p className="mt-1 text-[15px] text-irent-muted">
            {count === 1 ? t.basedOnOne : t.basedOn.replace('{count}', String(count))}
          </p>
        </div>
      </div>
    </Card>
  );
}
