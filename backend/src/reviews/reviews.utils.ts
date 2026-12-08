import type { ReviewRole, Review } from './entities/review.entity.js';
import type { ReviewCountsDto, ReviewResponseDto, ReviewsSummaryDto } from './dto/review-response.dto.js';

// simon jackson -> simon j.
export function formatName(firstName: string, lastName: string): string
{
    if (lastName === '')
        return firstName;
    return `${firstName} ${lastName.charAt(0)}.`;
}

// turns a review into a card
export function toReviewResponse(review: Review): ReviewResponseDto
{
    return {
        id: review.id,
        rating: review.rating,
        comment: review.comment,
        role: review.role,
        reviewer: {
            id: review.reviewerId,
            name: formatName(review.reviewer.firstName, review.reviewer.lastName),
            avatarUrl: review.reviewer.avatarUrl ?? null,
        },
        listingTitle: {
            ar: review.handshake.listing.titleAr,
            fr: review.handshake.listing.titleFr,
            en: review.handshake.listing.titleEn,
        },
        createdAt: review.createdAt,
    };
}

// average and count
export function buildSummary(reviews: ReviewResponseDto[]): ReviewsSummaryDto
{
    if (reviews.length === 0)
        return { average: 0, count: 0 };

    let total = 0;
    for (const review of reviews)
        total += review.rating;

    const average = Math.round((total / reviews.length) * 10) / 10;
    return { average, count: reviews.length };
}

// counts for the tabs
export function buildCounts(reviews: ReviewResponseDto[]): ReviewCountsDto
{
    return {
        all: reviews.length,
        owner: reviews.filter((review) => review.role === 'owner').length,
        tenant: reviews.filter((review) => review.role === 'tenant').length,
        roommate: reviews.filter((review) => review.role === 'roommate').length,
    };
}

// keeps the reviews of the open tab
export function filterByRole(reviews: ReviewResponseDto[], role: 'all' | ReviewRole): ReviewResponseDto[]
{
    if (role === 'all')
        return reviews;
    return reviews.filter((review) => review.role === role);
}
