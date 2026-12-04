import { Ban, Home, MapPin } from "lucide-react";
import { resolveMediaUrl } from "../../services/chatService";
import type { ApiListingRef, ApiRemovedListing } from "../../services/chatService";
import type { ChatTranslations } from "../../translations";
import type { Language } from "../../types";
import { fmt, getLocale } from "./chatUtils";

/** "mine" and "theirs" follow the bubble colors; "composer" is the card above the send bar. */
type CardTone = "mine" | "theirs" | "composer";

interface ListingRefCardProps {
  listing: ApiListingRef;
  lang: Language;
  t: ChatTranslations;
  tone: CardTone;
}

function toneClasses(tone: CardTone) {
  return {
    box: tone === "mine" ? "bg-white/15" : tone === "theirs" ? "bg-[var(--color-background)]" : "bg-[var(--color-accent-soft)]",
    muted: tone === "mine" ? "text-white/80" : "text-[var(--color-muted)]",
    label: tone === "mine" ? "text-white/90" : "text-[var(--color-accent-dark)]",
  };
}

/** The house a message asks about: photo, title, city and price. */
export default function ListingRefCard({ listing, lang, t, tone }: ListingRefCardProps) {
  const image = resolveMediaUrl(listing.imageUrl);
  const title = listing.title[lang] || listing.title.en;
  const city = listing.city[lang] || listing.city.en;
  const price = fmt(t.listingPrice, { price: new Intl.NumberFormat(getLocale(lang)).format(listing.price) });
  const { box, muted, label } = toneClasses(tone);

  return (
    <div className={`flex min-w-0 items-center gap-3 rounded-xl p-2 ${box}`}>
      {image ? (
        <img src={image} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface)] text-[var(--color-accent)]" aria-hidden="true">
          <Home size={24} />
        </span>
      )}
      <div className="min-w-0 flex-1 text-start leading-5">
        <p className={`flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide ${label}`}>
          <Home size={12} aria-hidden="true" /> {t.aboutListing}
        </p>
        <p className="truncate text-sm font-semibold"><bdi>{title}</bdi></p>
        <p className={`flex min-w-0 items-center gap-1 text-xs ${muted}`}>
          <MapPin size={12} className="shrink-0" aria-hidden="true" />
          <span className="truncate"><bdi>{city}</bdi> · <bdi>{price}</bdi></span>
        </p>
      </div>
    </div>
  );
}

interface RemovedListingCardProps {
  removed: ApiRemovedListing;
  lang: Language;
  t: ChatTranslations;
  tone: "mine" | "theirs";
}

/** The card of a house deleted since: the title and city it had (when known), no photo, no price. */
export function RemovedListingCard({ removed, lang, t, tone }: RemovedListingCardProps) {
  const title = removed.title ? removed.title[lang] || removed.title.en : t.listingRemovedUnknown;
  const city = removed.city ? removed.city[lang] || removed.city.en : null;
  const { box, muted, label } = toneClasses(tone);

  return (
    <div className={`flex min-w-0 items-center gap-3 rounded-xl p-2 ${box}`}>
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface)] text-[var(--color-muted)] opacity-80" aria-hidden="true">
        <Home size={24} />
      </span>
      <div className="min-w-0 flex-1 text-start leading-5">
        <p className={`flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide ${label}`}>
          <Home size={12} aria-hidden="true" /> {t.aboutListing}
        </p>
        <p className="truncate text-sm font-semibold"><bdi>{title}</bdi></p>
        <p className={`flex min-w-0 items-center gap-1 text-xs ${muted}`}>
          <Ban size={12} className="shrink-0" aria-hidden="true" />
          <span className="truncate">
            {city && (
              <>
                <bdi>{city}</bdi> ·{" "}
              </>
            )}
            {t.listingRemoved}
          </span>
        </p>
      </div>
    </div>
  );
}
