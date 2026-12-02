// same types as the frontend friendService
export type FriendshipStatus = 'none' | 'pending_sent' | 'pending_received' | 'friends';

export class FriendUserDto {
  id!: number;
  firstName!: string;
  lastName!: string;
  avatarUrl!: string | null;
}

export class FriendshipStatusDto {
  status!: FriendshipStatus;
}

export class FriendDto {
  user!: FriendUserDto;
  since!: Date;
  online!: boolean;
}

export class FriendRequestDto {
  user!: FriendUserDto;
  sentAt!: Date;
}

export class FriendRequestsDto {
  incoming!: FriendRequestDto[];
  outgoing!: FriendRequestDto[];
}

export class UserSearchResultDto {
  user!: FriendUserDto;
  status!: FriendshipStatus;
  // one of us blocked the other in the chat: no friend request possible
  blocked!: boolean;
}
