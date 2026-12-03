import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntitySubscriberInterface, UpdateEvent } from 'typeorm';
import { User } from '../auth/user.entity.js';
import { ChatGateway } from './chat.gateway.js';

const PUBLIC_PROFILE_FIELDS = ['firstName', 'lastName', 'avatarUrl'];

@Injectable()
export class ProfileSyncSubscriber implements EntitySubscriberInterface<User> {
  constructor(
    dataSource: DataSource,
    private readonly chatGateway: ChatGateway,
  ) {
    dataSource.subscribers.push(this);
  }

  listenTo() {
    return User;
  }

  afterUpdate(event: UpdateEvent<User>) {
    const changed = event.updatedColumns.map((column) => column.propertyName);
    // The saved row, overwritten by what changed (both can be partial).
    const entity: Partial<User> = Object.assign({}, event.databaseEntity, event.entity);
    const userId = Number(entity.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) return;

    // Password changed or reset: live connections of the old sessions are closed.
    if (changed.includes('sessionVersion')) {
      void this.chatGateway.closeOldSessions(userId, Number(entity.sessionVersion ?? 0)).catch(() => undefined);
    }
    if (!changed.some((name) => PUBLIC_PROFILE_FIELDS.includes(name))) return;

    void this.chatGateway
      .broadcastProfile(userId, {
        firstName: entity.firstName ?? null,
        lastName: entity.lastName ?? null,
        avatarUrl: entity.avatarUrl ?? null,
      })
      .catch(() => undefined);
  }
}
