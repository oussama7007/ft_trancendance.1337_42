import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { unlink } from 'node:fs/promises';
import { join } from 'node:path';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User, toPublicUser } from '../auth/user.entity.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  private async requireUser(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async updateAvatar(userId: number, avatarUrl: string) {
    const user = await this.requireUser(userId);
    const oldAvatar = user.avatarUrl;

    user.avatarUrl = avatarUrl;

    const updatedUser = await this.userRepository.save(user);

    if (
      oldAvatar &&
      oldAvatar.startsWith('/uploads/avatars/') &&
      oldAvatar !== avatarUrl
    ) {
      const filename = oldAvatar.slice('/uploads/avatars/'.length);

      if (filename && !filename.includes('/') && !filename.includes('\\')) {
        await unlink(join(process.cwd(), 'uploads', 'avatars', filename)).catch(
          () => undefined,
        );
      }
    }

    return toPublicUser(updatedUser);
  }

  async getMyProfile(userId: number) {
    return toPublicUser(await this.requireUser(userId));
  }

  async updateMyProfile(userId: number, data: UpdateProfileDto) {
    const user = await this.requireUser(userId);

    if (data.firstName !== undefined) {
      user.firstName = data.firstName;
    }

    if (data.lastName !== undefined) {
      user.lastName = data.lastName;
    }

    if (data.bio !== undefined) {
      user.bio = data.bio.trim() || null;
    }

    // Each link must belong to its own site: linkedin.com, instagram.com, facebook.com.
    for (const network of ['linkedin', 'instagram', 'facebook'] as const) {
      const link = data[network];

      if (link !== undefined) {
        user[network] = this.validateSocialUrl(link, `${network}.com`);
      }
    }

    return toPublicUser(await this.userRepository.save(user));
  }

  private validateSocialUrl(
    value: string | null,
    domain: string,
  ): string | null {
    if (!value?.trim()) {
      return null;
    }

    const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;

    try {
      const url = new URL(candidate);

      const validDomain =
        url.hostname === domain || url.hostname.endsWith(`.${domain}`);

      if (
        (url.protocol !== 'https:' && url.protocol !== 'http:') ||
        !validDomain
      ) {
        throw new Error('Invalid URL');
      }

      return url.toString();
    } catch {
      throw new BadRequestException(`Invalid ${domain} URL`);
    }
  }
}
