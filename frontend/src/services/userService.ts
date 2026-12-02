const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

// same type as the backend PublicProfileDto
export interface PublicProfile
{
  id: number;
  firstName: string;
  lastName: string;
  fullName: string;
  gender: string;
  age: number | null;
  bio: string | null;
  avatarUrl: string | null;
  linkedin: string | null;
  instagram: string | null;
  facebook: string | null;
}

// profile of another user
export async function getUserProfile(userId: number): Promise<PublicProfile>
{
  const response = await fetch(`${API_URL}/users/${userId}`, { credentials: 'include' });
  if (!response.ok)
    throw new Error(`Request failed with status ${response.status}`);
  return response.json() as Promise<PublicProfile>;
}
