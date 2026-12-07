import {
  Controller,
  BadRequestException,
  Body,
  Get,
  Patch,
  Post,
  UnsupportedMediaTypeException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { readFile, unlink } from 'node:fs/promises';

import { FileInterceptor } from '@nestjs/platform-express';

import { ProfileService } from './profile.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { avatarUploadOptions } from './avatar-upload-options.js';
import { ALLOWED_TYPES } from '../chat/chat-files.js';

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
  async uploadAvatar(
    @CurrentUserId() userId: number,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Please select a valid image');
    }

    // The browser chooses the MIME type, so the real bytes must match it too.
    if (!ALLOWED_TYPES[file.mimetype]?.matches(await readFile(file.path))) {
      await unlink(file.path).catch(() => undefined);
      throw new UnsupportedMediaTypeException('This file is not a real image');
    }

    return this.profileService.updateAvatar(
      userId,
      `/uploads/avatars/${file.filename}`,
    );
  }
}
