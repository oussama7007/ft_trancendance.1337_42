import { API_URL } from '../config';
import type { User } from '../types';
import { api } from './api';

export interface ProfileUpdate {
    firstName?: string;
    lastName?: string;
    bio?: string;
    linkedin?: string | null;
    instagram?: string | null;
    facebook?: string | null;
}

// The profile pages expect an error to be thrown when a request fails.
async function send(path: string, method = 'GET', body?: object): Promise<User> {
    const result = await api<User>(path, method, body);

    if (!result.ok) {
        throw new Error(result.message || 'Request failed');
    }

    return result.data;
}

export function getMyProfile() {
    return send('/profile/me');
}

export function updateMyProfile(data: ProfileUpdate) {
    return send('/profile/me', 'PATCH', data);
}

export function uploadMyAvatar(file: File) {
    const formData = new FormData();

    formData.append('avatar', file);

    return send('/profile/avatar', 'POST', formData);
}

export function getAvatarUrl(
    avatarUrl?: string | null,
) {
    if (!avatarUrl) {
        return undefined;
    }

    if (avatarUrl.startsWith('http')) {
        return avatarUrl;
    }

    return `${API_URL}${avatarUrl}`;
}
