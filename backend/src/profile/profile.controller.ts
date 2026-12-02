import {
  Controller,
  BadRequestException,
  Body,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';

import { ProfileService } from './profile.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { avatarUploadOptions } from './avatar-upload-options.js';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUserId } from '../handshake/decorators/current-user-id.decorator.js';

@Controller('profile')
@UseGuards(JwtAuthGuard)
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get('me')
  getMyProfile(@CurrentUserId() userId: number) {
    return this.profileService.getMyProfile(userId);
  }

  @Patch('me')
  updateMyProfile(
    @CurrentUserId() userId: number,
    @Body() data: UpdateProfileDto,
  ) {
    return this.profileService.updateMyProfile(userId, data);
  }

  @Post('avatar')
  @UseInterceptors(FileInterceptor('avatar', avatarUploadOptions))
  uploadAvatar(
    @CurrentUserId() userId: number,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Please select a valid image');
    }

    return this.profileService.updateAvatar(
      userId,
      `/uploads/avatars/${file.filename}`,
    );
  }
}
