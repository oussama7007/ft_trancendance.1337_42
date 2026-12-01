import { ApiError } from './apiError';
import type { AnalyticsData, AnalyticsRange } from '../types/analytics';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export async function fetchAnalytics(
    range: AnalyticsRange,
    signal?: AbortSignal,
): Promise<AnalyticsData> {
    const response = await fetch(`${API_URL}/analytics?range=${range}`, {
        credentials: 'include',
        signal,
    });

    if (!response.ok) {
        throw new ApiError(response.status);
    }

    return response.json();
}

// Tell the backend that someone opened a listing's details.
// Only for signed-in users: the backend reads the viewer from the cookie and
// ignores the owner and repeated views of the same listing within a day.
export async function recordListingView(listingId: number): Promise<void> {
    try {
        await fetch(`${API_URL}/analytics/views/${listingId}`, {
            method: 'POST',
            credentials: 'include',
        });
    } catch {
        // A lost view must never break the page.
    }
}
