import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../auth/user.entity.js';
import { ChatService } from '../chat/chat.service.js';
import { PublicProfileDto } from './dto/public-profile.dto.js';
import { toPublicProfile } from './users.utils.js';

@Injectable()
export class UsersService
{
  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    private readonly chatService: ChatService,
  ) {}

  // profile of another user, hidden when one of us blocked the other
  async getProfile(userId: number, viewerId: number): Promise<PublicProfileDto>
  {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user || await this.chatService.isBlockedBetween(userId, viewerId))
      throw new NotFoundException('User not found');
    return toPublicProfile(user);
  }
}
