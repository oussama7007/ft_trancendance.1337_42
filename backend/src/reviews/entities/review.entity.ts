import
{
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Unique,
  Check,
  Index,
  ManyToOne,
  JoinColumn
} from 'typeorm';

import { User } from '../../auth/user.entity.js';
import { Handshake } from '../../handshake/entities/handshake.entity.js';

export type ReviewRole = 'owner' | 'tenant' | 'roommate';

@Entity('reviews')
@Unique('unique_review_per_handshake', ['handshakeId', 'reviewerId'])
@Check('CHK_review_rating', '"rating" >= 1 AND "rating" <= 5')
@Check('CHK_review_role', `"role" IN ('owner', 'tenant', 'roommate')`)
@Check('CHK_review_comment_length', 'char_length("comment") BETWEEN 1 AND 500')
@Check('CHK_review_different_users', '"reviewer_id" <> "reviewed_id"')
@Index('IDX_reviews_reviewed_id', ['reviewedId'])
export class Review
{
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({name: 'handshake_id', type: 'integer'})
    handshakeId!: number;

    @Column({name: 'reviewer_id', type: 'integer'})
    reviewerId!: number;

    @Column({name: 'reviewed_id', type: 'integer'})
    reviewedId: number;

    @Column({type: 'varchar', length: 10})
    role: ReviewRole;

    @Column({type: 'smallint'})
    rating: number;

    @Column({type: 'text'})
    comment: string;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'reviewer_id', foreignKeyConstraintName: 'FK_reviews_reviewer' })
    reviewer: User;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'reviewed_id', foreignKeyConstraintName: 'FK_reviews_reviewed' })
    reviewed: User;

    @ManyToOne(() => Handshake, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'handshake_id', foreignKeyConstraintName: 'FK_reviews_handshake' })
    handshake: Handshake;
}
