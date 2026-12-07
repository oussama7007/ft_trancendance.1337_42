import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from '../auth/user.entity.js';
import { Listing } from './listing.entity.js';

// One row for each photo or video uploaded for a listing: who uploaded it,
// and the listing that uses it (null until the listing is published).
// A file can only go into a listing of the person who uploaded it, and only once.
@Entity('listing_uploads')
@Unique('UQ_listing_uploads_file_name', ['fileName'])
export class ListingUpload {
  @PrimaryGeneratedColumn({ primaryKeyConstraintName: 'PK_listing_uploads' })
  id: number;

  @Column()
  fileName: string;

  @Column()
  ownerId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId', foreignKeyConstraintName: 'FK_listing_uploads_owner' })
  owner?: User;

  @Column({ type: 'int', nullable: true })
  listingId: number | null;

  @ManyToOne(() => Listing, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listingId', foreignKeyConstraintName: 'FK_listing_uploads_listing' })
  listing?: Listing;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
