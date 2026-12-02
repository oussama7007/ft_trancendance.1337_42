import { Home, MapPin } from "lucide-react";
import { resolveMediaUrl } from "../../services/chatService";
import type { ApiListingRef } from "../../services/chatService";
import type { ChatTranslations } from "../../translations";
import type { Language } from "../../types";
import { fmt, getLocale } from "./chatUtils";

interface ListingRefCardProps {
  listing: ApiListingRef;
  lang: Language;
  t: ChatTranslations;
  /** "mine" and "theirs" follow the bubble colors; "composer" is the card above the send bar. */
  tone: "mine" | "theirs" | "composer";
}

/** The house a message asks about: photo, title, city and price. */
export default function ListingRefCard({ listing, lang, t, tone }: ListingRefCardProps) {
  const image = resolveMediaUrl(listing.imageUrl);
  const title = listing.title[lang] || listing.title.en;
  const city = listing.city[lang] || listing.city.en;
  const price = fmt(t.listingPrice, { price: new Intl.NumberFormat(getLocale(lang)).format(listing.price) });

  const box =
    tone === "mine"
      ? "bg-white/15"
      : tone === "theirs"
        ? "bg-[var(--color-background)]"
        : "bg-[var(--color-accent-soft)]";
  const muted = tone === "mine" ? "text-white/80" : "text-[var(--color-muted)]";
  const label = tone === "mine" ? "text-white/90" : "text-[var(--color-accent-dark)]";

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
