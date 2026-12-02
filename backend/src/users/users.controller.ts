import { Controller, Get, Param, ParseIntPipe, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUserId } from '../handshake/decorators/current-user-id.decorator.js';
import { PublicProfileDto } from './dto/public-profile.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController
{
  constructor(private readonly usersService: UsersService) {}

  // the profile page of another user
  @Get(':userId')
  getProfile(
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUserId() viewerId: number,
  ): Promise<PublicProfileDto>
  {
    return this.usersService.getProfile(userId, viewerId);
  }
}
