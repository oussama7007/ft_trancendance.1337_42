import type { Listing } from './index';
import type { FriendUser } from '../services/friendService';

export type GenderChoice = 'any' | 'male' | 'female';

export interface Roommate {
  id: number;
  monthlyShare: number;
  peopleWanted: number;
  placesLeft: number;
  genderPreference: GenderChoice;
  listing: Listing;
  owner: FriendUser | null;
  members: FriendUser[];
}

export interface NewRoommatePost {
  listingId: number;
  monthlyShare: number;
  peopleWanted: number;
  genderPreference: GenderChoice;
}
