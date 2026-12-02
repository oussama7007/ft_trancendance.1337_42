import { IsIn, IsOptional } from 'class-validator';
import type { ReviewRole } from '../entities/review.entity.js';

export class ReviewsQueryDto
{
    @IsOptional()
    @IsIn(['all', 'owner', 'tenant', 'roommate'])
    role?: 'all' | ReviewRole;
}
