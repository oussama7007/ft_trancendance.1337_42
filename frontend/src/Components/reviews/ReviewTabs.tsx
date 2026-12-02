import { translations } from '../../translations';
import type { Language } from '../../types';
import type { ReviewTab, ReviewsResult } from '../../services/reviewService';
import { Button } from '@/components/ui/button';

interface ReviewTabsProps
{
  tab: ReviewTab;
  counts: ReviewsResult['counts'];
  lang: Language;
  onChange: (tab: ReviewTab) => void;
}

const tabs: ReviewTab[] = ['all', 'owner', 'tenant', 'roommate'];

// the three review tabs
export default function ReviewTabs({ tab, counts, lang, onChange }: ReviewTabsProps)
{
  const t = translations[lang].reviews;
  const labels = { all: t.tabAll, owner: t.tabOwner, tenant: t.tabTenant, roommate: t.tabRoommate };

  return (
    <div className="flex flex-wrap gap-2 sm:gap-3">
      {tabs.map((id) =>
      {
        const active = id === tab;

        return (
          <Button
            key={id}
            variant={active ? 'default' : 'ghost'}
            size="lg"
            onClick={() => onChange(id)}
            className={`rounded-full px-4 text-[15px] font-bold sm:h-12 sm:gap-3 sm:px-6 sm:text-[17px] ${active ? '' : 'bg-irent-background text-irent-text hover:bg-irent-border'}`}
          >
            {labels[id]}
            <span className={`rounded-full px-2 text-xs font-bold leading-5 ${active ? 'bg-irent-surface/25' : 'bg-irent-border'}`}>
              {counts[id]}
            </span>
          </Button>
        );
      })}
    </div>
  );
}
