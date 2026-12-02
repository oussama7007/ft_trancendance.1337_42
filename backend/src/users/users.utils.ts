import type { User } from '../auth/user.entity.js';
import type { PublicProfileDto } from './dto/public-profile.dto.js';

// 2000-05-20 -> 26
export function calculateAge(dateOfBirth: string, today: Date): number | null
{
  const [year, month, day] = dateOfBirth.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day)
    return null;

  let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day))
    age -= 1;
  return age >= 0 && age <= 120 ? age : null;
}

// keeps only the public fields, never the email or phone
export function toPublicProfile(user: User): PublicProfileDto
{
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: `${user.firstName} ${user.lastName}`,
    gender: user.gender,
    age: calculateAge(user.dateOfBirth, new Date()),
    bio: user.bio ?? null,
    avatarUrl: user.avatarUrl ?? null,
    linkedin: user.linkedin ?? null,
    instagram: user.instagram ?? null,
    facebook: user.facebook ?? null,
  };
}
