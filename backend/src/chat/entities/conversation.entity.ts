import type { Relation } from 'typeorm';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToOne,
  JoinColumn,
  Check,
  Index,
} from 'typeorm';
import { Message } from './message.entity.js';
import { User } from '../../auth/user.entity.js';

@Entity('conversations')
@Check('CHK_conversation_different_participants', `"participant_one_id" <> "participant_two_id"`)
// One chat per pair of people, whatever their order (index on LEAST/GREATEST, made by a migration).
@Index('UQ_conversations_pair', { synchronize: false })
// Made by the ChatAttachmentsAndReceipts migration; declared so a generated migration never drops them.
@Index('IDX_conversations_participant_one', { synchronize: false })
@Index('IDX_conversations_participant_two', { synchronize: false })
export class Conversation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'participant_one_id', type: 'integer' })
  participantOneId!: number;

  // Both people must exist, and the chat goes with a deleted account (ChatForeignKeys migration).
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'participant_one_id', foreignKeyConstraintName: 'FK_conversations_participant_one_id' })
  participantOne?: Relation<User>;

  @Column({ name: 'participant_two_id', type: 'integer' })
  participantTwoId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'participant_two_id', foreignKeyConstraintName: 'FK_conversations_participant_two_id' })
  participantTwo?: Relation<User>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => Message, (message) => message.conversation)
  messages!: Relation<Message[]>;
}
