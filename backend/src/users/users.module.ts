import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../auth/user.entity.js';
import { SharedJwtModule } from '../auth/jwt.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User]), SharedJwtModule, ChatModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
