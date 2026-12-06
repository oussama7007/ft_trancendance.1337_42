import type { Relation } from 'typeorm';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../auth/user.entity.js';
import { Listing } from '../../listings/listing.entity.js';
import { Conversation } from './conversation.entity.js';
import type { LocalizedText } from './message.entity.js';

export enum InterestRequestStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
}

// What the tenant asked for: to rent the listing, or to share it as a roommate.
export enum InterestRequestKind {
  LISTING = 'LISTING',
  ROOMMATE = 'ROOMMATE',
}

@Entity('interest_requests')
// One request per person, house and kind, even if Contact is clicked many times at once.
@Index('UQ_interest_requests_tenant_listing_kind', ['tenantId', 'listingId', 'kind'], { unique: true })
export class InterestRequest {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  tenantId: number;

  // Both people must exist, and the request goes with a deleted account (ChatForeignKeys migration).
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId', foreignKeyConstraintName: 'FK_interest_requests_tenant_id' })
  tenant?: Relation<User>;

  @Column()
  ownerId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId', foreignKeyConstraintName: 'FK_interest_requests_owner_id' })
  owner?: Relation<User>;

  // Null once the house is deleted: the request stays in the lists, named by listingTitle.
  @Column({ type: 'integer', nullable: true })
  listingId: number | null;

  @ManyToOne(() => Listing, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'listingId', foreignKeyConstraintName: 'FK_interest_requests_listing_id' })
  listing?: Relation<Listing> | null;

  @Column({
    type: 'enum',
    enum: InterestRequestKind,
    default: InterestRequestKind.LISTING,
  })
  kind: InterestRequestKind;

  @Column({
    type: 'enum',
    enum: InterestRequestStatus,
    default: InterestRequestStatus.PENDING,
  })
  status: InterestRequestStatus;

  // Null until the chat opens.
  @Column({ type: 'integer', nullable: true })
  conversationId: number | null;

  @ManyToOne(() => Conversation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'conversationId', foreignKeyConstraintName: 'FK_interest_requests_conversation_id' })
  conversation?: Relation<Conversation> | null;

  // The house's title when the request was sent, so the lists still name it after the house is deleted.
  @Column({ type: 'jsonb', nullable: true })
  listingTitle: LocalizedText | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
