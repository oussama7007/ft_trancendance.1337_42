import { Star } from 'lucide-react';
import { translations } from '../../translations';
import type { Language } from '../../types';
import { Button } from '@/components/ui/button';

interface StarRatingProps
{
  value: number;
  size?: number;
  lang?: Language;
  onChange?: (value: number) => void;
}

// five stars, clickable with onChange
export default function StarRating({ value, size = 18, lang = 'en', onChange }: StarRatingProps)
{
  const stars = [1, 2, 3, 4, 5];

  return (
    <div className="flex items-center gap-1">
      {stars.map((star) =>
      {
        const fill = Math.min(Math.max(value - star + 1, 0), 1) * 100;

        const icon = (
          <span className="relative inline-block" style={{ width: size, height: size }}>
            <Star size={size} className="absolute start-0 top-0 text-irent-border" fill="currentColor" strokeWidth={0} />
            <span className="absolute start-0 top-0 overflow-hidden" style={{ width: `${fill}%`, height: size }}>
              <Star size={size} className="text-irent-accent" fill="currentColor" strokeWidth={0} />
            </span>
          </span>
        );

        if (!onChange)
          return <span key={star}>{icon}</span>;

        return (
          <Button
            key={star}
            variant="ghost"
            onClick={() => onChange(star)}
            aria-label={translations[lang].reviews.stars.replace('{count}', String(star))}
            className="h-auto p-0 transition-transform hover:scale-110 hover:bg-transparent"
          >
            {icon}
          </Button>
        );
      })}
    </div>
  );
}
