import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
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

  @Column()
  ownerId: number;

  @Column()
  listingId: number;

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

  @Column({ nullable: true })
  conversationId: number;

  // The house's title when the request was sent, so the lists still name it after the house is deleted.
  @Column({ type: 'jsonb', nullable: true })
  listingTitle: LocalizedText | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
