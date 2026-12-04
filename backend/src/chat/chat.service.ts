import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { access, mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

import { Conversation } from './entities/conversation.entity.js';
import { Message } from './entities/message.entity.js';
import type { ListingSnapshot, LocalizedText, MessageType } from './entities/message.entity.js';
import {
  InterestRequest,
  InterestRequestKind,
  InterestRequestStatus,
} from './entities/interest-request.entity.js';
import { User } from '../auth/user.entity.js';
import { Listing } from '../listings/listing.entity.js';
import { RoommatePost } from '../roommates/roommate-post.entity.js';
import { PresenceService } from './presence.service.js';
import { RateLimiter } from './rate-limiter.js';
import {
  ALLOWED_TYPES,
  MAX_SIZE_BY_KIND,
  normalizeMimeType,
  sanitizeFileName,
} from './chat-files.js';
import {
  CHAT_UPLOADS_FOLDER,
  GLOBAL_STORAGE_QUOTA,
  MAX_CAPTION_LENGTH,
  MAX_MESSAGE_LENGTH,
  MESSAGES_PAGE_SIZE,
  TEXT_RATE_LIMIT,
  UPLOAD_RATE_LIMIT,
  USER_STORAGE_QUOTA,
  STORAGE_FILES_LIST_SIZE,
} from './chat.constants.js';

/** The house a message asks about, as shown on its card. */
export interface ListingRef {
  id: number;
  title: { en: string; fr: string; ar: string };
  city: { en: string; fr: string; ar: string };
  price: number;
  imageUrl: string | null;
}

export interface PublicMessage {
  id: number;
  conversationId: number;
  isMine: boolean;
  type: MessageType;
  content: string;
  createdAt: Date;
  readAt: Date | null;
  deleted: boolean;
  attachment: {
    name: string;
    mime: string;
    size: number;
    duration: number | null;
    url: string;
    // The file is no longer on the server's disk: the page shows it as unavailable without asking for it.
    missing?: boolean;
  } | null;
  listing: ListingRef | null;
  // The house of the card was deleted (or can no longer be found): the card stays, shown as no longer
  // available. title and city are null for a card sent alone before titles were kept.
  removedListing: { title: LocalizedText | null; city: LocalizedText | null } | null;
}

export interface UploadedChatFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

function chatError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ statusCode: status, code, message }, status);
}

// Files a user keeps: attachments in their conversations, sent or received, that they did not remove.
// $1 is the user id; the query aliases are m (messages) and c (conversations).
const KEPT_FILES_FROM = `FROM messages m
         JOIN conversations c ON c.id = m.conversation_id`;
const KEPT_FILES_WHERE = `WHERE (c.participant_one_id = $1 OR c.participant_two_id = $1)
          AND m.attachment_size IS NOT NULL AND m.deleted_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM hidden_messages h WHERE h.message_id = m.id AND h.user_id = $1)`;

export function safeAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) || url.startsWith('/') ? url : null;
}

// A text in the three languages; an empty language takes another one.
function localizedOf(en: string, fr: string, ar: string): LocalizedText {
  return { en: en || fr || ar, fr: fr || en || ar, ar: ar || fr || en };
}

export function listingRefOf(listing: Listing): ListingRef {
  return {
    id: Number(listing.id),
    title: localizedOf(listing.titleEn, listing.titleFr, listing.titleAr),
    city: localizedOf(listing.cityEn, listing.cityFr, listing.cityAr),
    price: Number(listing.price),
    imageUrl: safeAvatarUrl(listing.imageUrl),
  };
}

/** What a house card shows, kept with the message for when the house is deleted. */
export function listingSnapshotOf(listing: Listing): ListingSnapshot {
  return {
    title: localizedOf(listing.titleEn, listing.titleFr, listing.titleAr),
    city: localizedOf(listing.cityEn, listing.cityFr, listing.cityAr),
  };
}

// A card whose house is gone: deleted (the message keeps no link to it) or hidden by a soft delete.
// A card sent alone before titles were kept has no text left: it is shown the same way, without a title,
// instead of an empty bubble. The listing relation must be loaded with the message.
function removedListingOf(message: Message): PublicMessage['removedListing'] {
  if (message.listingSnapshot) return { title: message.listingSnapshot.title, city: message.listingSnapshot.city };
  if (message.type === 'text' && !message.content?.trim()) return { title: null, city: null };
  return null;
}

export function fullNameOf(firstName?: string | null, lastName?: string | null): string {
  return [firstName, lastName].filter(Boolean).join(' ').trim();
}

// Postgres "unique_violation": a unique index refused a duplicate row.
function isUniqueViolation(error: unknown): boolean {
  return error instanceof QueryFailedError && (error.driverError as { code?: string } | undefined)?.code === '23505';
}

@Injectable()
export class ChatService implements OnModuleInit {
  private readonly textLimiter = new RateLimiter(TEXT_RATE_LIMIT.max, TEXT_RATE_LIMIT.windowMs);
  private readonly uploadLimiter = new RateLimiter(UPLOAD_RATE_LIMIT.max, UPLOAD_RATE_LIMIT.windowMs);
  private readonly uploadsFolder = resolve(process.cwd(), CHAT_UPLOADS_FOLDER);

  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,

    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,

    @InjectRepository(InterestRequest)
    private readonly interestRequestRepository: Repository<InterestRequest>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(Listing)
    private readonly listingRepository: Repository<Listing>,

    @InjectRepository(RoommatePost)
    private readonly roommatePostRepository: Repository<RoommatePost>,

    private readonly presence: PresenceService,
  ) {}

  async onModuleInit() {
    await mkdir(this.uploadsFolder, { recursive: true });
    // Files both people removed before this cleanup existed are still on disk: free them now.
    await this.releaseUnusedAttachments().catch(() => undefined);
  }

  async findOrCreateConversation(userA: number, userB: number): Promise<Conversation> {
    this.validateId(userA, 'userId');
    this.validateId(userB, 'userId');

    if (userA === userB) {
      throw new BadRequestException('A conversation requires two different users');
    }

    const existing = await this.findConversationBetween(userA, userB);
    if (existing) return existing;

    const otherUserExists = await this.userRepository.exists({ where: { id: userB } });
    if (!otherUserExists) throw new NotFoundException('User not found');

    try {
      return await this.conversationRepository.save(
        this.conversationRepository.create({ participantOneId: userA, participantTwoId: userB }),
      );
    } catch (error) {
      // The other click created the chat at the same moment: use that one.
      const created = isUniqueViolation(error) ? await this.findConversationBetween(userA, userB) : null;
      if (created) return created;
      throw error;
    }
  }

  async getConversations(userId: number, search?: string) {
    this.validateId(userId, 'userId');

    const params: unknown[] = [userId];
    let searchSql = '';
    const term = search?.trim();

    if (term) {
      params.push(`%${term.replace(/[\\%_]/g, '\\$&')}%`);
      searchSql = `AND (COALESCE(u."firstName", '') || ' ' || COALESCE(u."lastName", '')) ILIKE $2 ESCAPE '\\'`;
    }

    const rows: Array<{
      id: number;
      updated_at: Date;
      peer_id: number;
      first_name: string | null;
      last_name: string | null;
      avatar_url: string | null;
    }> = await this.conversationRepository.query(
      `SELECT c.id, c.updated_at,
              CASE WHEN c.participant_one_id = $1 THEN c.participant_two_id ELSE c.participant_one_id END AS peer_id,
              u."firstName" AS first_name, u."lastName" AS last_name, u."avatarUrl" AS avatar_url
         FROM conversations c
         LEFT JOIN "user" u
           ON u.id = CASE WHEN c.participant_one_id = $1 THEN c.participant_two_id ELSE c.participant_one_id END
        WHERE (c.participant_one_id = $1 OR c.participant_two_id = $1) ${searchSql}
        ORDER BY c.updated_at DESC
        LIMIT 200`,
      params,
    );

    if (rows.length === 0) return [];

    const ids = rows.map((row) => Number(row.id));

    const lastIdRows: Array<{ id: number }> = await this.messageRepository.query(
      `SELECT DISTINCT ON (m.conversation_id) m.id
         FROM messages m
        WHERE m.conversation_id = ANY($1)
          AND NOT EXISTS (SELECT 1 FROM hidden_messages h WHERE h.message_id = m.id AND h.user_id = $2)
        ORDER BY m.conversation_id, m.id DESC`,
      [ids, userId],
    );
    const lastMessages = lastIdRows.length
      ? await this.messageRepository.find({
          where: { id: In(lastIdRows.map((r) => Number(r.id))) },
          relations: { listing: true },
        })
      : [];

    const unreadRows: Array<{ conversation_id: number; count: number }> =
      await this.messageRepository.query(
        `SELECT m.conversation_id, COUNT(*)::int AS count
           FROM messages m
          WHERE m.conversation_id = ANY($1) AND m.sender_id <> $2
            AND m.read_at IS NULL AND m.deleted_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM hidden_messages h WHERE h.message_id = m.id AND h.user_id = $2)
          GROUP BY m.conversation_id`,
        [ids, userId],
      );

    const blocks = await this.getBlocksWith(userId, rows.map((row) => Number(row.peer_id)));
    const muted = await this.getMutedIds(userId, ids);
    const lastById = new Map(lastMessages.map((m) => [m.conversationId, m]));
    const unreadById = new Map(unreadRows.map((r) => [Number(r.conversation_id), Number(r.count)]));

    return rows.map((row) => {
      const id = Number(row.id);
      const peerId = Number(row.peer_id);
      const last = lastById.get(id);
      const blockedByMe = blocks.blockedByMe.has(peerId);
      const blockedByPeer = blocks.blockedByPeer.has(peerId);
      const hidePresence = blockedByMe || blockedByPeer;

      return {
        id,
        updatedAt: row.updated_at,
        peer: {
          name: fullNameOf(row.first_name, row.last_name) || null,
          avatarUrl: safeAvatarUrl(row.avatar_url),
          online: hidePresence ? false : this.presence.isOnline(peerId),
          lastSeen: hidePresence ? null : this.presence.getLastSeen(peerId),
        },
        lastMessage: last ? this.toPublicMessage(last, userId) : null,
        unreadCount: unreadById.get(id) ?? 0,
        blockedByMe,
        blockedByPeer,
        muted: muted.has(id),
      };
    });
  }

  async getPeerProfile(conversationId: number, userId: number) {
    const conversation = await this.findConversationForUser(conversationId, userId);
    const peerId = this.getPeerId(conversation, userId);

    const user = await this.userRepository.findOne({ where: { id: peerId } });
    if (!user) throw new NotFoundException('User not found');
    const block = await this.getBlockState(userId, peerId);
    const hidePresence = block.blockedByMe || block.blockedByPeer;

    const [rating]: Array<{ count: number; average: number | null }> =
      await this.userRepository.query(
        `SELECT COUNT(*)::int AS count, AVG(rating)::float AS average FROM reviews WHERE reviewed_id = $1`,
        [peerId],
      );

    return {
      userId: peerId,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: fullNameOf(user.firstName, user.lastName),
      avatarUrl: safeAvatarUrl(user.avatarUrl),
      bio: user.bio ?? null,
      linkedin: user.linkedin ?? null,
      instagram: user.instagram ?? null,
      facebook: user.facebook ?? null,
      online: hidePresence ? false : this.presence.isOnline(peerId),
      lastSeen: hidePresence ? null : this.presence.getLastSeen(peerId),
      blockedByMe: block.blockedByMe,
      blockedByPeer: block.blockedByPeer,
      rating: {
        count: Number(rating?.count ?? 0),
        average: rating?.average != null ? Math.round(Number(rating.average) * 10) / 10 : null,
      },
      conversationSince: conversation.createdAt,
    };
  }

  async getContacts(userId: number): Promise<Array<{ conversationId: number; peerId: number }>> {
    const rows: Array<{ id: number; peer_id: number }> = await this.conversationRepository.query(
      `SELECT id, CASE WHEN participant_one_id = $1 THEN participant_two_id ELSE participant_one_id END AS peer_id
         FROM conversations
        WHERE participant_one_id = $1 OR participant_two_id = $1`,
      [userId],
    );
    return rows.map((row) => ({ conversationId: Number(row.id), peerId: Number(row.peer_id) }));
  }

  async getMessages(conversationId: number, userId: number, before?: number, limit = MESSAGES_PAGE_SIZE) {
    this.validateId(conversationId, 'conversationId');
    this.validateId(userId, 'userId');
    await this.findConversationForUser(conversationId, userId);

    const query = this.messageRepository
      .createQueryBuilder('m')
      .addSelect('m.attachmentPath')
      .leftJoinAndSelect('m.listing', 'listing')
      .where('m.conversationId = :conversationId', { conversationId })
      .andWhere('NOT EXISTS (SELECT 1 FROM hidden_messages h WHERE h.message_id = m.id AND h.user_id = :userId)', { userId })
      .orderBy('m.id', 'DESC')
      .take(limit + 1);
    if (before) query.andWhere('m.id < :before', { before });
    const page = await query.getMany();

    const hasMore = page.length > limit;
    const kept = page.slice(0, limit).reverse();
    const missing = await this.findMissingFiles(kept);
    const messages = kept.map((m) => this.toPublicMessage(m, userId, missing.has(Number(m.id))));
    return { messages, hasMore };
  }

  // Messages whose file is no longer on the disk (removed by hand, lost when moving the server).
  // Asking for such a file would only give a 404 in the browser console.
  private async findMissingFiles(messages: Message[]): Promise<Set<number>> {
    const checks = messages
      .filter((m) => m.attachmentPath && m.deletedAt == null)
      .map(async (m) => {
        const found = await access(join(this.uploadsFolder, basename(m.attachmentPath!))).then(() => true, () => false);
        return found ? null : Number(m.id);
      });
    return new Set((await Promise.all(checks)).filter((id): id is number => id !== null));
  }

  async sendText(conversationId: number, senderId: number, content: string | undefined, listingId?: number) {
    this.validateId(conversationId, 'conversationId');
    this.validateId(senderId, 'senderId');

    const text = typeof content === 'string' ? content.trim() : '';
    // A house card can be sent alone; any other message needs text.
    if (!text && listingId == null) throw new BadRequestException('Message content cannot be empty');
    if (text.length > MAX_MESSAGE_LENGTH) {
      throw chatError(HttpStatus.PAYLOAD_TOO_LARGE, 'MESSAGE_TOO_LONG', 'Message too long');
    }

    const conversation = await this.findConversationForUser(conversationId, senderId);
    await this.assertNotBlocked(senderId, this.getPeerId(conversation, senderId));

    // The house can be deleted while its card waits in the send bar: the text still goes, without the card,
    // and the answer says so, instead of an error that the browser console would show.
    let listing: Listing | null = null;
    let listingRemoved = false;
    if (listingId != null) {
      try {
        listing = await this.findListingOfConversation(conversation, listingId);
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
        listingRemoved = true;
      }
    }
    // A card sent alone whose house is gone: there is nothing left to send.
    if (listingRemoved && !text) return { conversation, message: null, listingRemoved };

    if (!this.textLimiter.tryConsume(senderId)) {
      throw chatError(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMIT', 'You are sending messages too fast');
    }

    const message = await this.messageRepository.save(
      this.messageRepository.create({
        conversationId,
        senderId,
        content: text,
        type: 'text',
        listingId: listing?.id ?? null,
        listingSnapshot: listing ? listingSnapshotOf(listing) : null,
      }),
    );
    message.listing = listing;
    await this.touchConversation(conversationId);

    return { conversation, message, listingRemoved };
  }

  async sendAttachment(
    conversationId: number,
    senderId: number,
    file: UploadedChatFile | undefined,
    caption?: string,
    duration?: number,
  ) {
    this.validateId(conversationId, 'conversationId');
    this.validateId(senderId, 'senderId');

    if (!file || !file.buffer?.length) throw new BadRequestException('A file is required');

    const conversation = await this.findConversationForUser(conversationId, senderId);
    await this.assertNotBlocked(senderId, this.getPeerId(conversation, senderId));

    const mime = normalizeMimeType(file.mimetype);
    const allowed = ALLOWED_TYPES[mime];
    if (!allowed) {
      throw chatError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'FILE_TYPE', 'This file type is not allowed');
    }
    if (!allowed.matches(file.buffer)) {
      throw chatError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'FILE_TYPE', 'The file content does not match its type');
    }

    const size = file.buffer.length;
    if (size > MAX_SIZE_BY_KIND[allowed.kind]) {
      throw chatError(HttpStatus.PAYLOAD_TOO_LARGE, 'FILE_TOO_LARGE', 'This file is too large');
    }

    const text = (caption ?? '').trim();
    if (text.length > MAX_CAPTION_LENGTH) {
      throw chatError(HttpStatus.PAYLOAD_TOO_LARGE, 'MESSAGE_TOO_LONG', 'Caption too long');
    }

    if (!this.uploadLimiter.tryConsume(senderId)) {
      throw chatError(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMIT', 'You are sending files too fast');
    }

    await this.assertStorageQuota(senderId, size);

    const storedName = `${randomUUID()}${allowed.extension}`;
    const diskPath = join(this.uploadsFolder, storedName);
    await writeFile(diskPath, file.buffer, { flag: 'wx' });

    try {
      const message = await this.messageRepository.save(
        this.messageRepository.create({
          conversationId,
          senderId,
          content: text,
          type: allowed.kind,
          attachmentPath: storedName,
          attachmentName: sanitizeFileName(file.originalname, allowed.extension),
          attachmentMime: mime,
          attachmentSize: size,
          audioDuration: allowed.kind === 'audio' && duration != null ? Math.round(duration) : null,
        }),
      );
      await this.touchConversation(conversationId);
      return { conversation, message };
    } catch (error) {
      await unlink(diskPath).catch(() => undefined);
      throw error;
    }
  }

  async getAttachment(messageId: number, userId: number) {
    this.validateId(messageId, 'messageId');

    const message = await this.messageRepository
      .createQueryBuilder('m')
      .addSelect('m.attachmentPath')
      .where('m.id = :messageId', { messageId })
      .getOne();

    if (!message || !message.attachmentPath || message.deletedAt) {
      throw new NotFoundException('Attachment not found');
    }

    await this.findConversationForUser(message.conversationId, userId);

    return {
      path: join(this.uploadsFolder, basename(message.attachmentPath)),
      mime: message.attachmentMime ?? 'application/octet-stream',
      name: message.attachmentName ?? 'file',
      size: message.attachmentSize ?? undefined,
    };
  }

  async deleteMessage(messageId: number, userId: number) {
    this.validateId(messageId, 'messageId');

    const message = await this.messageRepository
      .createQueryBuilder('m')
      .addSelect('m.attachmentPath')
      .where('m.id = :messageId', { messageId })
      .getOne();

    if (!message) throw new NotFoundException('Message not found');

    const conversation = await this.findConversationForUser(message.conversationId, userId);

    if (message.senderId !== userId) {
      throw new ForbiddenException('You can only delete your own messages');
    }

    const oldPath = message.attachmentPath;

    if (!message.deletedAt) {
      await this.messageRepository.update(message.id, {
        deletedAt: new Date(),
        content: '',
        attachmentPath: null,
        attachmentName: null,
        attachmentMime: null,
        attachmentSize: null,
        audioDuration: null,
        listingId: null,
        listingSnapshot: null,
      });
      if (oldPath) {
        await unlink(join(this.uploadsFolder, basename(oldPath))).catch(() => undefined);
      }
    }

    const updated = await this.messageRepository.findOneByOrFail({ id: message.id });
    return { conversation, message: updated };
  }

  async markAsRead(conversationId: number, userId: number) {
    const conversation = await this.findConversationForUser(conversationId, userId);

    const result = await this.messageRepository
      .createQueryBuilder()
      .update(Message)
      .set({ readAt: () => 'now()' })
      .where('conversation_id = :conversationId', { conversationId })
      .andWhere('sender_id <> :userId', { userId })
      .andWhere('read_at IS NULL')
      .execute();

    return { conversation, updated: result.affected ?? 0 };
  }

  async getUnreadTotal(userId: number): Promise<number> {
    this.validateId(userId, 'userId');
    const [row]: Array<{ count: number }> = await this.messageRepository.query(
      `SELECT COUNT(*)::int AS count
         FROM messages m
         JOIN conversations c ON c.id = m.conversation_id
        WHERE (c.participant_one_id = $1 OR c.participant_two_id = $1)
          AND m.sender_id <> $1 AND m.read_at IS NULL AND m.deleted_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM hidden_messages h WHERE h.message_id = m.id AND h.user_id = $1)`,
      [userId],
    );
    return Number(row?.count ?? 0);
  }

  async hideMessage(messageId: number, userId: number) {
    this.validateId(messageId, 'messageId');

    const message = await this.messageRepository.findOne({ where: { id: messageId } });
    if (!message) throw new NotFoundException('Message not found');
    await this.findConversationForUser(message.conversationId, userId);

    await this.messageRepository.query(
      `INSERT INTO hidden_messages (message_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [messageId, userId],
    );
    // "Delete for me" keeps the file for the other person; it only leaves the server once both removed it.
    await this.releaseUnusedAttachments(message.id);
    return { conversationId: message.conversationId, messageId: message.id };
  }

  // Deletes the files of messages that both participants removed from their storage ("delete for me").
  // With a messageId only that message is checked, otherwise every message is.
  private async releaseUnusedAttachments(messageId?: number) {
    const result: unknown = await this.messageRepository.query(
      `WITH unused AS (
         SELECT m.id, m.attachment_path
           FROM messages m
           JOIN conversations c ON c.id = m.conversation_id
          WHERE m.attachment_path IS NOT NULL
            AND ($1::int IS NULL OR m.id = $1)
            AND EXISTS (SELECT 1 FROM hidden_messages h WHERE h.message_id = m.id AND h.user_id = c.participant_one_id)
            AND EXISTS (SELECT 1 FROM hidden_messages h WHERE h.message_id = m.id AND h.user_id = c.participant_two_id)
          FOR UPDATE OF m
       )
       UPDATE messages
          SET attachment_path = NULL, attachment_name = NULL, attachment_mime = NULL,
              attachment_size = NULL, audio_duration = NULL
         FROM unused
        WHERE messages.id = unused.id
       RETURNING unused.attachment_path AS path`,
      [messageId ?? null],
    );
    // The Postgres driver returns [rows, affectedCount] for UPDATE queries.
    const rows = (Array.isArray(result) && Array.isArray(result[0]) ? result[0] : result) as Array<{ path: string | null }>;
    for (const row of rows) {
      if (row.path) await unlink(join(this.uploadsFolder, basename(row.path))).catch(() => undefined);
    }
  }

  async getBlockState(userId: number, peerId: number) {
    const rows: Array<{ blocker_id: number }> = await this.messageRepository.query(
      `SELECT blocker_id FROM user_blocks
        WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
      [userId, peerId],
    );
    return {
      blockedByMe: rows.some((row) => Number(row.blocker_id) === userId),
      blockedByPeer: rows.some((row) => Number(row.blocker_id) === peerId),
    };
  }

  async isBlockedBetween(userA: number, userB: number): Promise<boolean> {
    const state = await this.getBlockState(userA, userB);
    return state.blockedByMe || state.blockedByPeer;
  }

  async setBlocked(conversationId: number, userId: number, blocked: boolean) {
    const conversation = await this.findConversationForUser(conversationId, userId);
    const peerId = this.getPeerId(conversation, userId);

    if (blocked) {
      await this.messageRepository.query(
        `INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, peerId],
      );
      // A friend request sent before the block can not be accepted any more, so it is removed.
      await this.messageRepository.query(
        `DELETE FROM friendships WHERE status = 'pending'
          AND ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))`,
        [userId, peerId],
      );
    } else {
      await this.messageRepository.query(
        `DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2`,
        [userId, peerId],
      );
    }

    const state = await this.getBlockState(userId, peerId);
    return { conversation, peerId, ...state };
  }

  async setMuted(conversationId: number, userId: number, muted: boolean) {
    await this.findConversationForUser(conversationId, userId);

    if (muted) {
      await this.messageRepository.query(
        `INSERT INTO conversation_mutes (user_id, conversation_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, conversationId],
      );
    } else {
      await this.messageRepository.query(
        `DELETE FROM conversation_mutes WHERE user_id = $1 AND conversation_id = $2`,
        [userId, conversationId],
      );
    }
    return { conversationId, muted };
  }

  async isHiddenFor(messageId: number, userId: number): Promise<boolean> {
    const rows: Array<{ found: number }> = await this.messageRepository.query(
      `SELECT 1 AS found FROM hidden_messages WHERE message_id = $1 AND user_id = $2 LIMIT 1`,
      [messageId, userId],
    );
    return rows.length > 0;
  }

  async isMuted(userId: number, conversationId: number): Promise<boolean> {
    return (await this.getMutedIds(userId, [conversationId])).has(conversationId);
  }

  private async getMutedIds(userId: number, conversationIds: number[]): Promise<Set<number>> {
    if (conversationIds.length === 0) return new Set();
    const rows: Array<{ conversation_id: number }> = await this.messageRepository.query(
      `SELECT conversation_id FROM conversation_mutes WHERE user_id = $1 AND conversation_id = ANY($2)`,
      [userId, conversationIds],
    );
    return new Set(rows.map((row) => Number(row.conversation_id)));
  }

  async getBlocksWith(userId: number, peerIds: number[]) {
    const blockedByMe = new Set<number>();
    const blockedByPeer = new Set<number>();
    if (peerIds.length === 0) return { blockedByMe, blockedByPeer };

    const rows: Array<{ blocker_id: number; blocked_id: number }> = await this.messageRepository.query(
      `SELECT blocker_id, blocked_id FROM user_blocks
        WHERE (blocker_id = $1 AND blocked_id = ANY($2)) OR (blocked_id = $1 AND blocker_id = ANY($2))`,
      [userId, peerIds],
    );
    for (const row of rows) {
      if (Number(row.blocker_id) === userId) blockedByMe.add(Number(row.blocked_id));
      else blockedByPeer.add(Number(row.blocker_id));
    }
    return { blockedByMe, blockedByPeer };
  }

  private async assertNotBlocked(senderId: number, peerId: number) {
    if (await this.isBlockedBetween(senderId, peerId)) {
      throw chatError(HttpStatus.FORBIDDEN, 'BLOCKED', 'You can not send messages in this conversation');
    }
  }

  async getInterestCounterparts(userId: number): Promise<number[]> {
    const rows: Array<{ other_id: number }> = await this.messageRepository.query(
      `SELECT DISTINCT CASE WHEN "tenantId" = $1 THEN "ownerId" ELSE "tenantId" END AS other_id
         FROM interest_requests
        WHERE "tenantId" = $1 OR "ownerId" = $1`,
      [userId],
    );
    return rows.map((row) => Number(row.other_id));
  }

  async verifyConversationAccess(conversationId: number, userId: number): Promise<Conversation> {
    return this.findConversationForUser(conversationId, userId);
  }

  getPeerId(conversation: Conversation, userId: number): number {
    return conversation.participantOneId === userId
      ? conversation.participantTwoId
      : conversation.participantOneId;
  }

  // null when the user no longer exists.
  async getSessionVersion(userId: number): Promise<number | null> {
    const user = await this.userRepository.findOne({ where: { id: userId }, select: { id: true, sessionVersion: true } });
    return user ? user.sessionVersion ?? 0 : null;
  }

  async getUserName(userId: number): Promise<string> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: { id: true, firstName: true, lastName: true },
    });
    return fullNameOf(user?.firstName, user?.lastName);
  }

  toPublicMessage(message: Message, viewerId: number, fileMissing = false): PublicMessage {
    const deleted = message.deletedAt != null;
    const hasAttachment = !deleted && message.type !== 'text' && message.attachmentMime != null;

    return {
      id: Number(message.id),
      conversationId: Number(message.conversationId),
      isMine: Number(message.senderId) === viewerId,
      type: message.type ?? 'text',
      content: deleted ? '' : message.content,
      createdAt: message.createdAt,
      readAt: message.readAt ?? null,
      deleted,
      attachment: hasAttachment
        ? {
            name: message.attachmentName ?? 'file',
            mime: message.attachmentMime!,
            size: Number(message.attachmentSize ?? 0),
            duration: message.audioDuration ?? null,
            url: `/chat/messages/${message.id}/attachment`,
            ...(fileMissing ? { missing: true } : {}),
          }
        : null,
      listing: !deleted && message.listing ? listingRefOf(message.listing) : null,
      removedListing: deleted || message.listing ? null : removedListingOf(message),
    };
  }

  /** The card shown in the send bar before asking about a house: only for a house of one of the two people. */
  // null (not 404) when the house is gone or belongs to neither of them: the chat just shows no card.
  async getListingRef(conversationId: number, userId: number, listingId: number): Promise<ListingRef | null> {
    const conversation = await this.findConversationForUser(conversationId, userId);
    try {
      return listingRefOf(await this.findListingOfConversation(conversation, listingId));
    } catch (error) {
      if (error instanceof NotFoundException) return null;
      throw error;
    }
  }

  // What the user already sent in the current windows, so the chat can stop before the server
  // refuses (a refused request shows as an error in the browser console).
  getSendLimits(userId: number) {
    return {
      text: { ...this.textLimiter.limits, recentAges: this.textLimiter.recentAges(userId) },
      upload: { ...this.uploadLimiter.limits, recentAges: this.uploadLimiter.recentAges(userId) },
    };
  }

  // Messages may only point to a house owned by one of the two people of the conversation.
  private async findListingOfConversation(conversation: Conversation, listingId: number): Promise<Listing> {
    this.validateId(listingId, 'listingId');
    const listing = await this.listingRepository.findOne({ where: { id: listingId } });
    if (
      !listing ||
      (listing.ownerId !== conversation.participantOneId && listing.ownerId !== conversation.participantTwoId)
    ) {
      throw new NotFoundException('Listing not found');
    }
    return listing;
  }

  /** The conversation two people already have, if any (it only exists once a request between them was accepted). */
  async findConversationBetween(userA: number, userB: number): Promise<Conversation | null> {
    return this.conversationRepository.findOne({
      where: [
        { participantOneId: userA, participantTwoId: userB },
        { participantOneId: userB, participantTwoId: userA },
      ],
      order: { id: 'ASC' },
    });
  }

  // How much of their quota a user has used, per type, and their largest files (to free space).
  // A user's storage is every file in their conversations (sent or received) they have not removed.
  async getStorage(userId: number) {
    this.validateId(userId, 'userId');

    const byKind: Array<{ type: string; count: number; size: string }> = await this.messageRepository.query(
      `SELECT m.type, COUNT(*)::int AS count, COALESCE(SUM(m.attachment_size), 0) AS size
         ${KEPT_FILES_FROM}
         ${KEPT_FILES_WHERE}
        GROUP BY m.type`,
      [userId],
    );

    const files: Array<{
      id: number; conversation_id: number; sender_id: number; type: string; attachment_name: string | null;
      attachment_size: number; created_at: Date; first_name: string | null; last_name: string | null;
    }> = await this.messageRepository.query(
      `SELECT m.id, m.conversation_id, m.sender_id, m.type, m.attachment_name, m.attachment_size, m.created_at,
              u."firstName" AS first_name, u."lastName" AS last_name
         ${KEPT_FILES_FROM}
         JOIN "user" u ON u.id = CASE WHEN c.participant_one_id = $1 THEN c.participant_two_id ELSE c.participant_one_id END
         ${KEPT_FILES_WHERE}
        ORDER BY m.attachment_size DESC, m.id DESC
        LIMIT $2`,
      [userId, STORAGE_FILES_LIST_SIZE],
    );

    const kinds = { image: { count: 0, size: 0 }, video: { count: 0, size: 0 }, audio: { count: 0, size: 0 }, file: { count: 0, size: 0 } };
    for (const row of byKind) {
      if (row.type in kinds) kinds[row.type as keyof typeof kinds] = { count: Number(row.count), size: Number(row.size) };
    }

    return {
      used: Object.values(kinds).reduce((sum, kind) => sum + kind.size, 0),
      limit: USER_STORAGE_QUOTA,
      byKind: kinds,
      files: files.map((row) => ({
        messageId: Number(row.id),
        conversationId: Number(row.conversation_id),
        type: row.type,
        isMine: Number(row.sender_id) === userId,
        name: row.attachment_name ?? 'file',
        size: Number(row.attachment_size),
        createdAt: row.created_at,
        peerName: fullNameOf(row.first_name, row.last_name) || null,
      })),
    };
  }

  private async assertStorageQuota(senderId: number, newSize: number) {
    const [mine]: Array<{ size: string | null }> = await this.messageRepository.query(
      `SELECT COALESCE(SUM(m.attachment_size), 0) AS size
         ${KEPT_FILES_FROM}
         ${KEPT_FILES_WHERE}`,
      [senderId],
    );
    if (Number(mine?.size ?? 0) + newSize > USER_STORAGE_QUOTA) {
      throw chatError(HttpStatus.PAYLOAD_TOO_LARGE, 'QUOTA', 'You do not have enough storage space');
    }

    // Files released by both people have attachment_size NULL, so only files still on disk count.
    const [total]: Array<{ size: string | null }> = await this.messageRepository.query(
      `SELECT COALESCE(SUM(attachment_size), 0) AS size FROM messages WHERE attachment_size IS NOT NULL AND deleted_at IS NULL`,
    );
    if (Number(total?.size ?? 0) + newSize > GLOBAL_STORAGE_QUOTA) {
      throw chatError(HttpStatus.INSUFFICIENT_STORAGE, 'SERVER_STORAGE_FULL', 'The server storage is full');
    }
  }

  private async touchConversation(conversationId: number) {
    await this.conversationRepository.update(conversationId, { updatedAt: new Date() });
  }

  private async findConversationForUser(conversationId: number, userId: number): Promise<Conversation> {
    this.validateId(conversationId, 'conversationId');
    this.validateId(userId, 'userId');

    const conversation = await this.conversationRepository.findOne({
      where: [
        { id: conversationId, participantOneId: userId },
        { id: conversationId, participantTwoId: userId },
      ],
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found for this user');
    }
    return conversation;
  }

  private validateId(value: number, field: string): void {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new BadRequestException(`${field} must be a positive integer`);
    }
  }

  async sendInterestRequest(
    tenantId: number,
    listingId: number,
    kind: InterestRequestKind = InterestRequestKind.LISTING,
  ) {
    try {
      return await this.saveInterestRequest(tenantId, listingId, kind);
    } catch (error) {
      // Another click saved the same request at the same moment: the second try finds it.
      if (!isUniqueViolation(error)) throw error;
      return this.saveInterestRequest(tenantId, listingId, kind);
    }
  }

  private async saveInterestRequest(tenantId: number, listingId: number, kind: InterestRequestKind) {
    this.validateId(tenantId, 'tenantId');
    this.validateId(listingId, 'listingId');

    const listing = await this.listingRepository.findOne({
      where: { id: listingId },
      select: { id: true, ownerId: true, titleEn: true, titleFr: true, titleAr: true },
    });
    if (!listing || !listing.ownerId) throw new NotFoundException('Listing not found');

    const ownerId = listing.ownerId;
    // Kept with the request, so the lists still name the house after it is deleted.
    const listingTitle = localizedOf(listing.titleEn, listing.titleFr, listing.titleAr);
    if (tenantId === ownerId) {
      throw new BadRequestException('You cannot send an interest request to yourself');
    }
    if (await this.isBlockedBetween(tenantId, ownerId)) {
      throw chatError(HttpStatus.FORBIDDEN, 'BLOCKED', 'You can not contact this owner');
    }
    // A roommate request only makes sense while the owner is looking for roommates.
    if (
      kind === InterestRequestKind.ROOMMATE &&
      !(await this.roommatePostRepository.existsBy({ listing: { id: listingId } }))
    ) {
      throw new NotFoundException('Roommate post not found');
    }

    // Asking to rent a listing and asking to share it are two separate requests.
    const existing = await this.interestRequestRepository.findOne({
      where: { tenantId, listingId, kind },
    });

    // They already talk (one of them accepted the other before): the owner does not have to accept again.
    // The request for this house is still kept, accepted and linked to their chat, so the handshake
    // and the owner's list know about this house too.
    const conversation = await this.findConversationBetween(tenantId, ownerId);
    if (conversation) {
      if (existing?.status === InterestRequestStatus.ACCEPTED && existing.conversationId === conversation.id) {
        return { request: existing, created: false, linked: false };
      }
      const request = await this.interestRequestRepository.save(
        existing
          ? Object.assign(existing, { status: InterestRequestStatus.ACCEPTED, conversationId: conversation.id, listingTitle })
          : this.interestRequestRepository.create({
              tenantId,
              ownerId,
              listingId,
              kind,
              status: InterestRequestStatus.ACCEPTED,
              conversationId: conversation.id,
              listingTitle,
            }),
      );
      return { request, created: false, linked: true };
    }

    if (existing && existing.status !== InterestRequestStatus.REJECTED) {
      return { request: existing, created: false, linked: false };
    }

    if (existing) {
      // Asked again after a decline. Only the click that changes the row counts as new, so two clicks at
      // the same moment notify the owner once.
      const result = await this.interestRequestRepository.update(
        { id: existing.id, status: InterestRequestStatus.REJECTED },
        { status: InterestRequestStatus.PENDING, listingTitle },
      );
      const request = await this.interestRequestRepository.findOneByOrFail({ id: existing.id });
      return { request, created: (result.affected ?? 0) > 0, linked: false };
    }

    const request = await this.interestRequestRepository.save(
      this.interestRequestRepository.create({
        tenantId,
        ownerId,
        listingId,
        kind,
        status: InterestRequestStatus.PENDING,
        listingTitle,
      }),
    );
    return { request, created: true, linked: false };
  }

  async getInterestStatus(
    tenantId: number,
    listingId: number,
    kind: InterestRequestKind = InterestRequestKind.LISTING,
  ) {
    const listing = await this.listingRepository.findOne({ where: { id: listingId }, select: { id: true, ownerId: true } });
    const request = await this.interestRequestRepository.findOne({
      where: { tenantId, listingId, kind },
    });

    if (listing?.ownerId && listing.ownerId !== tenantId) {
      // Blocked (either way): the Contact button says so at once, instead of sending a request that is refused.
      if (await this.isBlockedBetween(tenantId, listing.ownerId)) {
        return { status: request?.status ?? null, conversationId: null, blocked: true };
      }
      // Already talking with the owner (whatever house it was about): the Contact button opens that chat.
      const conversation = await this.findConversationBetween(tenantId, listing.ownerId);
      if (conversation) return { status: InterestRequestStatus.ACCEPTED, conversationId: conversation.id };
    }

    return request ? { status: request.status, conversationId: request.conversationId ?? null } : null;
  }

  getOwnerInterestRequests(ownerId: number) {
    return this.loadInterestRequests('owner', ownerId);
  }

  getSentInterestRequests(tenantId: number) {
    return this.loadInterestRequests('tenant', tenantId);
  }

  async getOwnerInterestRequest(ownerId: number, requestId: number) {
    const [request] = await this.loadInterestRequests('owner', ownerId, requestId);
    return request;
  }

  async getSentInterestRequest(tenantId: number, requestId: number) {
    const [request] = await this.loadInterestRequests('tenant', tenantId, requestId);
    return request;
  }

  // changed: false when another tab already accepted it (same answer, but no second notification).
  // One conditional update: when two tabs accept at the same moment, only one of them changes the row.
  async acceptInterestRequest(ownerId: number, requestId: number) {
    const request = await this.findOwnerRequest(ownerId, requestId);
    const conversation = await this.findOrCreateConversation(ownerId, request.tenantId);

    const result = await this.interestRequestRepository
      .createQueryBuilder()
      .update(InterestRequest)
      .set({ status: InterestRequestStatus.ACCEPTED, conversationId: conversation.id })
      .where('id = :id', { id: request.id })
      .andWhere('(status <> :accepted OR "conversationId" IS DISTINCT FROM :conversationId)', {
        accepted: InterestRequestStatus.ACCEPTED,
        conversationId: conversation.id,
      })
      .execute();
    const updated = await this.findOwnerRequest(ownerId, requestId);
    return { request: updated, conversation, changed: (result.affected ?? 0) > 0 };
  }

  // Already answered in another tab (the bell and the profile page): nothing changes and the answer gives
  // the current status, instead of an error that the browser console would show. An accepted request
  // stays accepted, because its chat is already open.
  async declineInterestRequest(ownerId: number, requestId: number) {
    const request = await this.findOwnerRequest(ownerId, requestId);
    // Only a waiting request can be declined; the update itself checks it, so two tabs decline it once.
    const result = await this.interestRequestRepository.update(
      { id: request.id, status: InterestRequestStatus.PENDING },
      { status: InterestRequestStatus.REJECTED },
    );
    const updated = await this.findOwnerRequest(ownerId, requestId);
    return { request: updated, changed: (result.affected ?? 0) > 0 };
  }

  private async findOwnerRequest(ownerId: number, requestId: number) {
    this.validateId(ownerId, 'ownerId');
    this.validateId(requestId, 'requestId');

    const request = await this.interestRequestRepository.findOne({
      where: { id: requestId, ownerId },
    });
    if (!request) throw new NotFoundException('Interest request not found');
    return request;
  }

  private async loadInterestRequests(side: 'owner' | 'tenant', userId: number, requestId?: number) {
    this.validateId(userId, 'userId');

    const query = this.interestRequestRepository
      .createQueryBuilder('req')
      .leftJoin(User, 'other', side === 'owner' ? 'other.id = req.tenantId' : 'other.id = req.ownerId')
      .leftJoin(Listing, 'listing', 'listing.id = req.listingId')
      .select([
        'req.id',
        'req.tenantId',
        'req.ownerId',
        'req.listingId',
        'req.kind',
        'req.status',
        'req.conversationId',
        'req.createdAt',
        'req.updatedAt',
        'req.listingTitle',
        'other.firstName',
        'other.lastName',
        'other.avatarUrl',
        'listing.id',
        'listing.titleEn',
        'listing.titleFr',
        'listing.titleAr',
      ])
      .where(side === 'owner' ? 'req.ownerId = :userId' : 'req.tenantId = :userId', { userId })
      .orderBy('req.updatedAt', 'DESC')
      .limit(100);

    if (requestId) query.andWhere('req.id = :requestId', { requestId });

    const result = await query.getRawAndEntities();

    return result.entities.map((req, index) => {
      const raw = result.raw[index];
      // The house was deleted (or soft-deleted): its title kept with the request is shown, marked as removed.
      const listingRemoved = raw.listing_id == null;
      return {
        id: req.id,
        listingId: req.listingId,
        kind: req.kind,
        status: req.status,
        conversationId: req.conversationId ?? null,
        createdAt: req.createdAt,
        updatedAt: req.updatedAt,
        personId: side === 'owner' ? req.tenantId : req.ownerId,
        personName: fullNameOf(raw.other_firstName, raw.other_lastName) || null,
        personAvatarUrl: safeAvatarUrl(raw.other_avatarUrl),
        listingTitle: listingRemoved
          ? {
              en: req.listingTitle?.en || null,
              fr: req.listingTitle?.fr || null,
              ar: req.listingTitle?.ar || null,
            }
          : {
              en: raw.listing_titleEn || raw.listing_titleFr || raw.listing_titleAr || null,
              fr: raw.listing_titleFr || raw.listing_titleEn || raw.listing_titleAr || null,
              ar: raw.listing_titleAr || raw.listing_titleFr || raw.listing_titleEn || null,
            },
        listingRemoved,
      };
    });
  }
}
