import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Server, Socket } from 'socket.io';
import { ChatService, fullNameOf, safeAvatarUrl } from './chat.service.js';
import { PresenceService } from './presence.service.js';
import { RateLimiter } from './rate-limiter.js';
import { TYPING_RATE_LIMIT } from './chat.constants.js';
import type { Conversation } from './entities/conversation.entity.js';
import type { Message } from './entities/message.entity.js';
import { isAllowedOrigin } from '../allowed-origins.js';
import { isDbId } from './parse-id.pipe.js';
import { Friendship } from '../friends/entities/friendship.entity.js';

// What a token holds once its signature is checked: anything the signer put there, so every field is checked.
interface JwtPayload {
  sub?: unknown;
  iat?: unknown;
  exp?: unknown;
  sessionVersion?: unknown;
}

// setTimeout waits about 24.8 days at most: a token valid for longer is checked again after that.
const MAX_TIMER_MS = 2 ** 31 - 1;

export type InterestRequestView = Awaited<ReturnType<ChatService['getOwnerInterestRequests']>>[number];
// linked: accepted at once because the two people already have a chat (no pop-up for it).
export type InterestEvent = 'created' | 'accepted' | 'declined' | 'linked';

const userRoom = (userId: number) => `user_${userId}`;

@WebSocketGateway({
  cors: {
    origin: (origin: string | undefined, done: (error: Error | null, allow?: boolean) => void) =>
      done(null, isAllowedOrigin(origin)),
    credentials: true,
  },
  maxHttpBufferSize: 16 * 1024,
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly typingLimiter = new RateLimiter(TYPING_RATE_LIMIT.max, TYPING_RATE_LIMIT.windowMs);

  constructor(
    private readonly chatService: ChatService,
    private readonly jwtService: JwtService,
    private readonly presence: PresenceService,
    @InjectRepository(Friendship) private readonly friendshipRepository: Repository<Friendship>,
  ) {}

  async handleConnection(client: Socket) {
    try {
      if (!isAllowedOrigin(client.handshake.headers.origin)) {
        client.disconnect(true);
        return;
      }

      const token = this.getCookie(client.handshake.headers.cookie, 'access_token');
      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
      // The same rules as the HTTP guard (JwtAuthGuard), so a token it refuses can't open the chat either.
      // The user id must be the number the server signs: Number() also turned "5", " 5", "0x5" or [5] into 5.
      const userId = payload.sub;
      if (typeof userId !== 'number' || !Number.isSafeInteger(userId) || userId <= 0) {
        client.disconnect(true);
        return;
      }

      // A password change ends the sessions opened before it.
      const sessionVersion = payload.sessionVersion ?? 0;
      if ((await this.chatService.getSessionVersion(userId)) !== sessionVersion) {
        client.disconnect(true);
        return;
      }

      client.data.userId = userId;
      client.data.sessionVersion = sessionVersion;
      // The HTTP guard refuses the token once it expires: the connection opened with it ends at that moment too.
      this.closeAtExpiry(client, payload.exp);
      await client.join(userRoom(userId));

      if (this.presence.add(userId, client.id)) {
        await this.broadcastPresence(userId, true);
        await this.broadcastFriendPresence(userId, true);
      }
    } catch {
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket) {
    clearTimeout(client.data.expiryTimer);
    const userId = Number(client.data.userId);
    if (!Number.isSafeInteger(userId) || userId <= 0) return;

    if (this.presence.remove(userId, client.id)) {
      await this.broadcastPresence(userId, false).catch(() => undefined);
      await this.broadcastFriendPresence(userId, false).catch(() => undefined);
    }
  }

  private closeAtExpiry(client: Socket, exp: unknown) {
    // Tokens without an expiry are never refused by the HTTP guard either.
    if (typeof exp !== 'number' || !client.connected) return;
    const wait = exp * 1000 - Date.now();
    if (wait <= 0) {
      client.disconnect(true);
      return;
    }
    const timer = setTimeout(() => this.closeAtExpiry(client, exp), Math.min(wait, MAX_TIMER_MS));
    timer.unref();
    client.data.expiryTimer = timer;
  }

  // tells my friends that i came online or left
  private async broadcastFriendPresence(userId: number, online: boolean) {
    const rows = await this.friendshipRepository.find({
      where: [
        { requesterId: userId, status: 'accepted' },
        { addresseeId: userId, status: 'accepted' },
      ],
    });

    for (const row of rows) {
      const friendId = row.requesterId === userId ? row.addresseeId : row.requesterId;
      if (await this.chatService.isBlockedBetween(userId, friendId)) continue;
      this.server.to(userRoom(friendId)).emit('friendPresence', { userId, online });
    }
  }

  private async broadcastPresence(userId: number, online: boolean) {
    const contacts = await this.chatService.getContacts(userId);
    const lastSeen = online ? null : this.presence.getLastSeen(userId);

    for (const { conversationId, peerId } of contacts) {
      if (await this.chatService.isBlockedBetween(userId, peerId)) continue;
      this.server.to(userRoom(peerId)).emit('presence', { conversationId, online, lastSeen });
    }
  }

  async emitNewMessage(conversation: Conversation, message: Message, senderName: string) {
    for (const viewerId of [conversation.participantOneId, conversation.participantTwoId]) {
      // The receiver's app needs to know if this chat is muted, to skip the toast, sound and desktop notification.
      const muted = viewerId !== message.senderId && (await this.chatService.isMuted(viewerId, conversation.id));
      this.server.to(userRoom(viewerId)).emit('newMessage', {
        ...this.chatService.toPublicMessage(message, viewerId),
        senderName,
        muted,
      });
    }
  }

  // Closes the live connections opened before a password change, so an old session stops getting messages.
  // "sessionChanged" lets the tab that changed the password connect again with its new cookie.
  async closeOldSessions(userId: number, sessionVersion: number) {
    const sockets = await this.server.in(userRoom(userId)).fetchSockets();
    for (const socket of sockets) {
      if (socket.data.sessionVersion === sessionVersion) continue;
      socket.emit('sessionChanged');
      socket.disconnect(true);
    }
  }

  emitMuteChanged(userId: number, conversationId: number, muted: boolean) {
    // Keeps the user's other tabs and devices in sync.
    this.server.to(userRoom(userId)).emit('muteChanged', { conversationId, muted });
  }

  async emitMessageDeleted(conversation: Conversation, message: Message) {
    for (const viewerId of [conversation.participantOneId, conversation.participantTwoId]) {
      // Someone who already deleted it "for me" must not see "This message was deleted" appear.
      if (await this.chatService.isHiddenFor(message.id, viewerId)) continue;
      this.server
        .to(userRoom(viewerId))
        .emit('messageDeleted', this.chatService.toPublicMessage(message, viewerId));
    }
  }

  async broadcastProfile(
    userId: number,
    profile: { firstName: string | null; lastName: string | null; avatarUrl: string | null },
  ) {
    const name = fullNameOf(profile.firstName, profile.lastName) || null;
    const avatarUrl = safeAvatarUrl(profile.avatarUrl);

    // Sent even when one of them blocked the other: a block hides presence, not the name and photo
    // (the chat list shows them anyway after a refresh).
    const contacts = await this.chatService.getContacts(userId);
    for (const { conversationId, peerId } of contacts) {
      this.server.to(userRoom(peerId)).emit('peerUpdated', { conversationId, name, avatarUrl });
    }

    const counterparts = await this.chatService.getInterestCounterparts(userId);
    for (const otherId of new Set(counterparts)) {
      this.server.to(userRoom(otherId)).emit('interestPeopleChanged');
    }
  }

  emitMessageHidden(userId: number, conversationId: number, messageId: number) {
    this.server.to(userRoom(userId)).emit('messageHidden', { conversationId, messageId });
  }

  emitBlockChanged(conversation: Conversation, userId: number, peerId: number, blockedByMe: boolean, blockedByPeer: boolean) {
    const blocked = blockedByMe || blockedByPeer;
    this.server.to(userRoom(userId)).emit('blockChanged', {
      conversationId: conversation.id,
      blockedByMe,
      blockedByPeer,
    });
    this.server.to(userRoom(peerId)).emit('blockChanged', {
      conversationId: conversation.id,
      blockedByMe: blockedByPeer,
      blockedByPeer: blockedByMe,
    });

    const presenceFor = (otherId: number) => ({
      conversationId: conversation.id,
      online: blocked ? false : this.presence.isOnline(otherId),
      lastSeen: blocked ? null : this.presence.getLastSeen(otherId),
    });
    this.server.to(userRoom(userId)).emit('presence', presenceFor(peerId));
    this.server.to(userRoom(peerId)).emit('presence', presenceFor(userId));
    this.emitFriendsChanged(userId, peerId);
  }

  emitMessagesRead(conversation: Conversation, readerId: number) {
    const peerId = this.chatService.getPeerId(conversation, readerId);
    const readAt = new Date();
    this.server.to(userRoom(peerId)).emit('messagesRead', { conversationId: conversation.id, readAt });
    this.server.to(userRoom(readerId)).emit('conversationRead', { conversationId: conversation.id });
  }

  emitIncomingInterest(ownerId: number, request: InterestRequestView, event: InterestEvent) {
    this.server.to(userRoom(ownerId)).emit('incomingInterestRequest', { event, request });
  }

  emitSentInterest(tenantId: number, request: InterestRequestView, event: InterestEvent) {
    this.server.to(userRoom(tenantId)).emit('sentInterestRequest', { event, request });
  }

  // tells the owner and the client that the handshake changed
  emitHandshakeChanged(listingId: number, clientId: number, ownerId: number) {
    this.server.to([userRoom(ownerId), userRoom(clientId)]).emit('handshakeChanged', { listingId, clientId });
  }

  // tells both users that their friends lists changed
  emitFriendsChanged(userId: number, otherId: number) {
    this.server.to([userRoom(userId), userRoom(otherId)]).emit('friendsChanged');
  }

  @SubscribeMessage('typing')
  async handleTyping(
    @MessageBody() data: { conversationId?: unknown; isTyping?: unknown },
    @ConnectedSocket() client: Socket,
  ) {
    const userId = Number(client.data.userId);
    const conversationId = Number(data?.conversationId);

    if (!Number.isSafeInteger(userId) || userId <= 0) return;
    // A chat id the database can't hold is not asked for (the query would fail).
    if (!isDbId(conversationId)) return;
    if (!this.typingLimiter.tryConsume(userId)) return;

    try {
      const conversation = await this.chatService.verifyConversationAccess(conversationId, userId);
      const peerId = this.chatService.getPeerId(conversation, userId);
      if (await this.chatService.isBlockedBetween(userId, peerId)) return;
      this.server.to(userRoom(peerId)).emit('typing', {
        conversationId,
        isTyping: data?.isTyping === true,
      });
    } catch {
    }
  }

  private getCookie(cookieHeader: string | undefined, name: string): string | undefined {
    if (!cookieHeader) return undefined;

    const cookie = cookieHeader
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${name}=`));

    if (!cookie) return undefined;
    try {
      return decodeURIComponent(cookie.substring(name.length + 1));
    } catch {
      return undefined;
    }
  }
}
