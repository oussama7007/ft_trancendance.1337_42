import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../auth/user.entity.js';
import { ChatGateway } from '../chat/chat.gateway.js';
import { ChatService } from '../chat/chat.service.js';
import { PresenceService } from '../chat/presence.service.js';
import {
  FriendChatDto,
  FriendDto,
  FriendRequestsDto,
  FriendshipStatusDto,
  UserSearchResultDto,
} from './dto/friend-response.dto.js';
import { Friendship } from './entities/friendship.entity.js';
import {
  escapeLikePattern,
  getFriendshipStatus,
  getOtherUser,
  toFriendUser,
} from './friends.utils.js';

// postgres error codes
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

const SEARCH_LIMIT = 20;

@Injectable()
export class FriendsService
{
  constructor(
    @InjectRepository(Friendship) private readonly friendshipRepository: Repository<Friendship>,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    private readonly chatGateway: ChatGateway,
    private readonly chatService: ChatService,
    private readonly presence: PresenceService,
  ) {}

  // my friends newest first
  async getFriends(me: number): Promise<FriendDto[]> {
    const rows = await this.friendshipRepository.find({
      where: [
        { requesterId: me, status: 'accepted' },
        { addresseeId: me, status: 'accepted' },
      ],
      relations: { requester: true, addressee: true },
      order: { updatedAt: 'DESC' },
    });

    // a friend blocked in the chat (by me or by them) is hidden until the block is removed
    const blocks = await this.chatService.getBlocksWith(me, rows.map((row) => getOtherUser(row, me).id));
    const friends: FriendDto[] = [];
    for (const row of rows) {
      const user = getOtherUser(row, me);
      if (blocks.blockedByMe.has(user.id) || blocks.blockedByPeer.has(user.id)) continue;
      friends.push({
        user: toFriendUser(user),
        since: row.updatedAt,
        online: this.presence.isOnline(user.id),
      });
    }
    return friends;
  }

  // pending requests i got and i sent
  async getRequests(me: number): Promise<FriendRequestsDto> {
    const rows = await this.friendshipRepository.find({
      where: [
        { addresseeId: me, status: 'pending' },
        { requesterId: me, status: 'pending' },
      ],
      relations: { requester: true, addressee: true },
      order: { createdAt: 'DESC' },
    });

    const toRequest = (row: Friendship) => ({
      user: toFriendUser(getOtherUser(row, me)),
      sentAt: row.createdAt,
    });

    return {
      incoming: rows.filter((row) => row.addresseeId === me).map(toRequest),
      outgoing: rows.filter((row) => row.requesterId === me).map(toRequest),
    };
  }

  // my status with one user
  async getStatus(me: number, otherId: number): Promise<FriendshipStatusDto> {
    this.assertNotSelf(me, otherId);
    await this.assertUserExists(otherId);

    const row = await this.findPair(me, otherId);
    return { status: getFriendshipStatus(row, me) };
  }

  // finds users by name with my status for each
  async searchUsers(me: number, text: string): Promise<UserSearchResultDto[]> {
    const users = await this.userRepository
      .createQueryBuilder('u')
      .where('u.id <> :me', { me })
      .andWhere(`("u"."firstName" || ' ' || "u"."lastName") ILIKE :pattern`, {
        pattern: `%${escapeLikePattern(text)}%`,
      })
      .orderBy('u.firstName', 'ASC')
      .addOrderBy('u.lastName', 'ASC')
      .limit(SEARCH_LIMIT)
      .getMany();

    if (users.length === 0) {
      return [];
    }

    const ids = users.map((user) => user.id);
    const rows = await this.friendshipRepository.find({
      where: [
        { requesterId: me, addresseeId: In(ids) },
        { requesterId: In(ids), addresseeId: me },
      ],
    });
    const blocks = await this.chatService.getBlocksWith(me, ids);

    return users.map((user) => {
      const row = rows.find((r) => r.requesterId === user.id || r.addresseeId === user.id) ?? null;
      return {
        user: toFriendUser(user),
        status: getFriendshipStatus(row, me),
        blocked: blocks.blockedByMe.has(user.id) || blocks.blockedByPeer.has(user.id),
      };
    });
  }

  // sends a friend request
  // When things changed at the same moment (a block, a double click, both sent one), the answer is
  // the current status instead of an error: a refused request shows as an error in the browser console.
  async sendRequest(me: number, otherId: number): Promise<FriendshipStatusDto> {
    this.assertNotSelf(me, otherId);
    await this.assertUserExists(otherId);

    if (await this.chatService.isBlockedBetween(me, otherId)) {
      return this.currentStatus(me, otherId, true);
    }
    const existing = await this.findPair(me, otherId);
    if (existing) {
      return { status: getFriendshipStatus(existing, me) };
    }

    try {
      await this.friendshipRepository.insert({
        requesterId: me,
        addresseeId: otherId,
        status: 'pending',
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      // both clicked at the same time
      if (code === UNIQUE_VIOLATION) {
        return this.currentStatus(me, otherId);
      }
      if (code === FOREIGN_KEY_VIOLATION) {
        throw new NotFoundException('User not found');
      }
      throw error;
    }

    this.chatGateway.emitFriendsChanged(me, otherId);
    return { status: 'pending_sent' };
  }

  // accepts a request they sent me
  async acceptRequest(me: number, otherId: number): Promise<FriendshipStatusDto> {
    if (await this.chatService.isBlockedBetween(me, otherId)) {
      return this.currentStatus(me, otherId, true);
    }
    const result = await this.friendshipRepository.update(
      { requesterId: otherId, addresseeId: me, status: 'pending' },
      { status: 'accepted' },
    );
    // cancelled or already accepted meanwhile
    if (!result.affected) {
      return this.currentStatus(me, otherId);
    }
    this.chatGateway.emitFriendsChanged(me, otherId);
    return { status: 'friends' };
  }

  // rejects a request they sent me
  async rejectRequest(me: number, otherId: number): Promise<FriendshipStatusDto> {
    const result = await this.friendshipRepository.delete({
      requesterId: otherId,
      addresseeId: me,
      status: 'pending',
    });
    if (!result.affected) {
      return this.currentStatus(me, otherId);
    }
    this.chatGateway.emitFriendsChanged(me, otherId);
    return { status: 'none' };
  }

  // cancels a request i sent
  async cancelRequest(me: number, otherId: number): Promise<FriendshipStatusDto> {
    const result = await this.friendshipRepository.delete({
      requesterId: me,
      addresseeId: otherId,
      status: 'pending',
    });
    // already accepted or rejected meanwhile
    if (!result.affected) {
      return this.currentStatus(me, otherId);
    }
    this.chatGateway.emitFriendsChanged(me, otherId);
    return { status: 'none' };
  }

  // removes a friend
  async removeFriend(me: number, otherId: number): Promise<FriendshipStatusDto> {
    const result = await this.friendshipRepository
      .createQueryBuilder()
      .delete()
      .where('status = :status', { status: 'accepted' })
      .andWhere(
        '((requester_id = :me AND addressee_id = :otherId) OR (requester_id = :otherId AND addressee_id = :me))',
        { me, otherId },
      )
      .execute();
    if (!result.affected) {
      return this.currentStatus(me, otherId);
    }
    this.chatGateway.emitFriendsChanged(me, otherId);
    return { status: 'none' };
  }

  // opens my chat with a friend, and creates it the first time
  // no chat when we are not friends or one of us blocked the other in the chat
  async openChat(me: number, otherId: number): Promise<FriendChatDto> {
    this.assertNotSelf(me, otherId);
    if (await this.chatService.isBlockedBetween(me, otherId)) {
      return { conversationId: null, blocked: true };
    }
    if (getFriendshipStatus(await this.findPair(me, otherId), me) !== 'friends') {
      return { conversationId: null };
    }
    const conversation = await this.chatService.findOrCreateConversation(me, otherId);
    return { conversationId: conversation.id };
  }

  // my status with this user right now
  private async currentStatus(me: number, otherId: number, blocked = false): Promise<FriendshipStatusDto> {
    const status = getFriendshipStatus(await this.findPair(me, otherId), me);
    return blocked ? { status, blocked } : { status };
  }

  // finds the row between two users
  private findPair(me: number, otherId: number): Promise<Friendship | null> {
    return this.friendshipRepository.findOne({
      where: [
        { requesterId: me, addresseeId: otherId },
        { requesterId: otherId, addresseeId: me },
      ],
    });
  }

  // stops adding yourself
  private assertNotSelf(me: number, otherId: number): void {
    if (me === otherId) {
      throw new BadRequestException('You cannot be friends with yourself');
    }
  }

  // 404 if the user does not exist
  private async assertUserExists(userId: number): Promise<void> {
    const exists = await this.userRepository.existsBy({ id: userId });
    if (!exists) {
      throw new NotFoundException('User not found');
    }
  }
}
