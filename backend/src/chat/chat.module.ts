import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Conversation } from './entities/conversation.entity.js';
import { Message } from './entities/message.entity.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { SharedJwtModule } from '../auth/jwt.module.js';
import { InterestRequest } from './entities/interest-request.entity.js';
import { ChatGateway } from './chat.gateway.js';
import { PresenceService } from './presence.service.js';
import { ProfileSyncSubscriber } from './profile-sync.subscriber.js';
import { User } from '../auth/user.entity.js';
import { Listing } from '../listings/listing.entity.js';
import { Friendship } from '../friends/entities/friendship.entity.js';
import { RoommatePost } from '../roommates/roommate-post.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, Message, InterestRequest, User, Listing, Friendship, RoommatePost]),
    SharedJwtModule,
  ],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway, PresenceService, ProfileSyncSubscriber],
  exports: [ChatService, ChatGateway, PresenceService],
})
export class ChatModule {}
