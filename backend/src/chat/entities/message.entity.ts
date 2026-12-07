import type { Relation } from 'typeorm';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Check,
} from 'typeorm';
import { Conversation } from './conversation.entity.js';
import { Listing } from '../../listings/listing.entity.js';
import { User } from '../../auth/user.entity.js';

export type MessageType = 'text' | 'image' | 'video' | 'audio' | 'file';

export interface LocalizedText {
  en: string;
  fr: string;
  ar: string;
}

/** What a house card showed when it was sent, kept for when the house is deleted. */
export interface ListingSnapshot {
  title: LocalizedText;
  city: LocalizedText;
}

@Entity('messages')
@Index('IDX_messages_conversation_id_id', ['conversationId', 'id'])
@Index('IDX_messages_listing_id', ['listingId'])
// Partial indexes made by the ChatAttachmentsAndReceipts migration (unread count, storage quota);
// declared so a generated migration never drops them.
@Index('IDX_messages_unread', { synchronize: false })
@Index('IDX_messages_sender_attachment', { synchronize: false })
// Same list as the AllowVideoMessages migration.
@Check('CHK_messages_type', `"type" IN ('text', 'image', 'video', 'audio', 'file')`)
@Check('CHK_messages_content_length', `char_length("content") <= 4000`)
export class Message {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'conversation_id', type: 'integer' })
  conversationId!: number;

  @Column({ name: 'sender_id', type: 'integer' })
  senderId!: number;

  // The sender must exist, and the messages go with a deleted account (ChatForeignKeys migration).
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sender_id', foreignKeyConstraintName: 'FK_messages_sender_id' })
  sender?: Relation<User>;

  @Column({ type: 'text', default: '' })
  content!: string;

  @Column({ type: 'varchar', length: 10, default: 'text' })
  type!: MessageType;

  @Column({ name: 'attachment_path', type: 'varchar', length: 255, nullable: true, select: false })
  attachmentPath!: string | null;

  @Column({ name: 'attachment_name', type: 'varchar', length: 255, nullable: true })
  attachmentName!: string | null;

  @Column({ name: 'attachment_mime', type: 'varchar', length: 120, nullable: true })
  attachmentMime!: string | null;

  @Column({ name: 'attachment_size', type: 'integer', nullable: true })
  attachmentSize!: number | null;

  @Column({ name: 'audio_duration', type: 'integer', nullable: true })
  audioDuration!: number | null;

  // The house this message asks about (set from a listing's Contact button), null for a normal message.
  @Column({ name: 'listing_id', type: 'integer', nullable: true })
  listingId!: number | null;

  @ManyToOne(() => Listing, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'listing_id', foreignKeyConstraintName: 'FK_messages_listing_id' })
  listing?: Relation<Listing> | null;

  // The house's title and city when the message was sent: after the house is deleted, the card
  // still says which house it was (made by the KeepListingTitles migration).
  @Column({ name: 'listing_snapshot', type: 'jsonb', nullable: true })
  listingSnapshot!: ListingSnapshot | null;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt!: Date | null;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(
    () => Conversation,
    (conversation) => conversation.messages,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'conversation_id' })
  conversation!: Relation<Conversation>;
}
