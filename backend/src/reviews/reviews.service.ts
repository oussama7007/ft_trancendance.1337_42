import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { Handshake } from '../handshake/entities/handshake.entity.js';
import { RoommatePost } from '../roommates/roommate-post.entity.js';
import { Review } from './entities/review.entity.js';
import type { ReviewRole } from './entities/review.entity.js';
import { CreateReviewDto } from './dto/create-review.dto.js';
import { CanReviewDto, ReviewsResultDto } from './dto/review-response.dto.js';
import { buildCounts, buildSummary, filterByRole, toReviewResponse } from './reviews.utils.js';

// postgres unique error
const UNIQUE_VIOLATION = '23505';

interface Reviewable
{
    handshake: Handshake;
    role: ReviewRole;
}

@Injectable()
export class ReviewsService
{
    constructor(
        @InjectRepository(Review) private readonly reviewRepository: Repository<Review>,
        @InjectRepository(Handshake) private readonly handshakeRepository: Repository<Handshake>,
        @InjectRepository(RoommatePost) private readonly roommateRepository: Repository<RoommatePost>) {}

    // reviews of a user with the summary and counts
    async findByUser(userId: number, role: 'all' | ReviewRole): Promise<ReviewsResultDto>
    {
        const rows = await this.reviewRepository.find({
            where: { reviewedId: userId },
            relations: { reviewer: true, handshake: { listing: true } },
            order: { createdAt: 'DESC' }
        });

        const all = rows.map(toReviewResponse);
        return {
            reviews: filterByRole(all, role),
            summary: buildSummary(all),
            counts: buildCounts(all)
        };
    }

    // checks if the button should show
    async canReview(reviewerId: number, reviewedId: number): Promise<CanReviewDto>
    {
        const found = await this.findReviewable(reviewerId, reviewedId);
        if (!found)
            return { allowed: false, role: null };
        return { allowed: true, role: found.role };
    }

    // saves a new review
    async create(reviewerId: number, reviewedId: number, dto: CreateReviewDto): Promise<void>
    {
        if (reviewerId === reviewedId)
            throw new BadRequestException('You cannot review yourself');

        const found = await this.findReviewable(reviewerId, reviewedId);
        if (!found)
            throw new ForbiddenException('You have no confirmed handshake to review');

        try
        {
            await this.reviewRepository.insert({
                handshakeId: found.handshake.id,
                reviewerId,
                reviewedId,
                role: found.role,
                rating: dto.rating,
                comment: dto.comment,
            });
        }
        catch (error)
        {
            if ((error as { code?: string }).code === UNIQUE_VIOLATION)
                throw new ConflictException('You already reviewed this handshake');
            throw error;
        }
    }

    // first confirmed handshake between us that i did not review yet
    private async findReviewable(reviewerId: number, reviewedId: number): Promise<Reviewable | null>
    {
        const confirmed = Not(IsNull());
        const handshakes = await this.handshakeRepository.find({
            where: [
                { ownerId: reviewerId, clientId: reviewedId, confirmedAt: confirmed },
                { ownerId: reviewedId, clientId: reviewerId, confirmedAt: confirmed },
            ],
            order: { confirmedAt: 'ASC' },
        });

        for (const handshake of handshakes)
        {
            const already = await this.reviewRepository.existsBy({ handshakeId: handshake.id, reviewerId });
            if (!already)
                return { handshake, role: handshake.ownerId === reviewerId ? 'owner' : 'tenant' };
        }
        return this.findRoommate(reviewerId, reviewedId);
    }

    // two clients of the same roommate post, the review goes on the reviewed handshake
    private async findRoommate(reviewerId: number, reviewedId: number): Promise<Reviewable | null>
    {
        const confirmed = Not(IsNull());
        const handshakes = await this.handshakeRepository.findBy({ clientId: reviewedId, confirmedAt: confirmed });

        for (const handshake of handshakes)
        {
            const listingId = handshake.listingId;
            const together = await this.handshakeRepository.existsBy({ listingId, clientId: reviewerId, confirmedAt: confirmed });
            const isPost = await this.roommateRepository.existsBy({ listing: { id: listingId } });
            const already = await this.reviewRepository.existsBy({ handshakeId: handshake.id, reviewerId });
            if (together && isPost && !already)
                return { handshake, role: 'roommate' };
        }
        return null;
    }
}
