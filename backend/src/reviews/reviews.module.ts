import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Handshake } from '../handshake/entities/handshake.entity.js';
import { SharedJwtModule } from '../auth/jwt.module.js';
import { RoommatePost } from '../roommates/roommate-post.entity.js';
import { Review } from './entities/review.entity.js';
import { ReviewsController } from './reviews.controller.js';
import { ReviewsService } from './reviews.service.js';

@Module({
    imports:        [TypeOrmModule.forFeature([Review, Handshake, RoommatePost]), SharedJwtModule],
    controllers:    [ReviewsController],
    providers:      [ReviewsService],
})
export class ReviewsModule {}
