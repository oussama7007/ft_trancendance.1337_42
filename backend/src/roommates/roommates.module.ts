import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { User } from '../auth/user.entity.js';
import { InterestRequest } from '../chat/entities/interest-request.entity.js';
import { Handshake } from '../handshake/entities/handshake.entity.js';
import { Listing } from '../listings/listing.entity.js';
import { ListingsModule } from '../listings/listings.module.js';
import { RoommatePost } from './roommate-post.entity.js';
import { RoommatesController } from './roommates.controller.js';
import { RoommatesService } from './roommates.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RoommatePost,
      Listing,
      Handshake,
      InterestRequest,
      User,
    ]),
    AuthModule,
    ListingsModule,
  ],
  controllers: [RoommatesController],
  providers: [RoommatesService],
  exports: [RoommatesService],
})
export class RoommatesModule {}
