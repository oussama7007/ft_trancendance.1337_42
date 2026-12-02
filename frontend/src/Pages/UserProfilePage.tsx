import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import type { Language } from '../types';
import { translations } from '../translations';
import { getAvatarUrl } from '../services/profile';
import { getUserProfile } from '../services/userService';
import type { PublicProfile } from '../services/userService';
import { ProfileHeader } from '../Components/profile/ProfileHeader';
import { ProfileDescription } from '../Components/profile/ProfileDescription';
import { SocialMediaCard } from '../Components/profile/SocialMediaCard';
import ReviewsSection from '../Components/reviews/ReviewsSection';
import { Alert } from '@/components/ui/alert';

interface UserProfilePageProps
{
  currentUserId: number;
  lang: Language;
}

interface UserProfileProps extends UserProfilePageProps
{
  userId: number;
}

// sends me to my own page or shows the other user
export function UserProfilePage({ currentUserId, lang }: UserProfilePageProps)
{
  const userId = Number(useParams().userId);

  if (userId === currentUserId)
    return <Navigate to="/profile" replace />;
  return <UserProfile key={userId} userId={userId} currentUserId={currentUserId} lang={lang} />;
}

// read only profile of another user
function UserProfile({ userId, currentUserId, lang }: UserProfileProps)
{
  const t = translations[lang];
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() =>
  {
    let ignore = false;

    getUserProfile(userId)
      .then((data) => { if (!ignore) setProfile(data); })
      .catch(() => { if (!ignore) setFailed(true); });

    return () => { ignore = true; };
  }, [userId]);

  const user = profile ? { ...profile, email: '', dateOfBirth: '' } : null;

  return (
    <main lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-[65vh] bg-irent-background px-3 py-5 sm:px-5 lg:px-8 lg:py-7">
      <div className="mx-auto w-full max-w-6xl">
        {failed && <Alert variant="danger">{t.userProfile.notFound}</Alert>}
        {!failed && !user && <p className="text-irent-muted">{t.userProfile.loading}</p>}

        {user && (
          <>
            <ProfileHeader
              user={user}
              avatar={getAvatarUrl(user.avatarUrl)}
              age={user.age}
              t={t.profile.header}
              avatarT={t.profile.avatar}
              lang={lang}
            />

            <div className="mt-5 grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-5">
                <ProfileDescription
                  description={user.bio ?? ''}
                  t={{ ...t.profile.description, empty: t.userProfile.noDescription }}
                />
                <SocialMediaCard user={user} lang={lang} t={t.profile.social} />
              </div>

              <ReviewsSection
                profileUserId={user.id}
                profileName={user.firstName}
                currentUserId={currentUserId}
                lang={lang}
              />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
