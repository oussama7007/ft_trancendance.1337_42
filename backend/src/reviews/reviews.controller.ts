import
{
    Body,
    Controller,
    Get,
    Param,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { IdPipe } from '../id.pipe.js';
import { CurrentUserId } from '../handshake/decorators/current-user-id.decorator.js';
import { CreateReviewDto } from './dto/create-review.dto.js';
import { ReviewsQueryDto } from './dto/reviews-query.dto.js';
import { CanReviewDto, ReviewsResultDto } from './dto/review-response.dto.js';
import { ReviewsService } from './reviews.service.js';

@Controller('users/:userId/reviews')
export class ReviewsController
{
    constructor(private readonly reviewsService: ReviewsService) {}

    // reviews of a profile with the rating and tab counts
    @Get()
    @UseGuards(JwtAuthGuard)
    findByUser(
        @Param('userId', IdPipe) userId: number,
        @Query() query: ReviewsQueryDto
    ): Promise<ReviewsResultDto>
    {
        return this.reviewsService.findByUser(userId, query.role ?? 'all');
    }

    // can the current user review this profile
    @Get('can-review')
    @UseGuards(JwtAuthGuard)
    canReview(
        @Param('userId', IdPipe) userId: number,
        @CurrentUserId() reviewerId: number
    ): Promise<CanReviewDto>
    {
        return this.reviewsService.canReview(reviewerId, userId);
    }

    // saves a review
    @Post()
    @UseGuards(JwtAuthGuard)
    create(
        @Param('userId', IdPipe) userId: number,
        @CurrentUserId() reviewerId: number,
        @Body() dto: CreateReviewDto
    ): Promise<void>
    {
        return this.reviewsService.create(reviewerId, userId, dto);
    }
}
