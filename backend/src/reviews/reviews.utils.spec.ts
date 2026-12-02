import type { ReviewRole } from './entities/review.entity.js';
import type { ReviewResponseDto } from './dto/review-response.dto.js';
import { buildCounts, buildSummary, filterByRole, formatName } from './reviews.utils.js';

function makeReview(rating: number, role: ReviewRole) {
  return { rating, role } as ReviewResponseDto;
}

const reviews = [makeReview(5, 'owner'), makeReview(4, 'tenant'), makeReview(4, 'tenant')];

describe('formatName', () => {
  it('keeps the first letter of the last name', () => {
    expect(formatName('simon', 'jackson')).toBe('simon j.');
  });

  it('keeps the first name when there is no last name', () => {
    expect(formatName('simon', '')).toBe('simon');
  });
});

describe('buildSummary', () => {
  it('is zero when there are no reviews', () => {
    expect(buildSummary([])).toEqual({ average: 0, count: 0 });
  });

  it('rounds the average to one digit', () => {
    expect(buildSummary(reviews)).toEqual({ average: 4.3, count: 3 });
  });
});

describe('buildCounts', () => {
  it('counts each role', () => {
    expect(buildCounts(reviews)).toEqual({ all: 3, owner: 1, tenant: 2, roommate: 0 });
  });
});

describe('filterByRole', () => {
  it('keeps everything for all', () => {
    expect(filterByRole(reviews, 'all')).toHaveLength(3);
  });

  it('keeps only the asked role', () => {
    expect(filterByRole(reviews, 'tenant')).toHaveLength(2);
  });
});
