import { ApiError } from '../api/apiError';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type FriendshipStatus = 'none' | 'pending_sent' | 'pending_received' | 'friends';

export interface FriendUser
{
  id: number;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export interface Friend
{
  user: FriendUser;
  since: string;
  online: boolean;
}

export interface FriendRequest
{
  user: FriendUser;
  sentAt: string;
}

export interface FriendRequests
{
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

export interface SearchResult
{
  user: FriendUser;
  status: FriendshipStatus;
  // one of us blocked the other in the chat
  blocked?: boolean;
}

// fetch with the login cookie
async function request<T>(path: string, method = 'GET'): Promise<T>
{
  const response = await fetch(`${API_URL}/friends${path}`, {
    method,
    credentials: 'include',
  });

  if (!response.ok) {
    throw new ApiError(response.status);
  }

  return response.json();
}

// what an action answers: the status now, and blocked when it was not done because of a block
export interface FriendActionResult
{
  status: FriendshipStatus;
  blocked?: boolean;
}

// runs an action and returns the new status
function changeStatus(path: string, method: string): Promise<FriendActionResult>
{
  return request<FriendActionResult>(path, method);
}

// opens my chat with a friend (created the first time); null when not friends or blocked
export function openChat(userId: number)
{
  return request<{ conversationId: number | null; blocked?: boolean }>(`/${userId}/chat`, 'POST');
}

// my friends
export function getFriends()
{
  return request<Friend[]>('');
}

// my requests
export function getRequests()
{
  return request<FriendRequests>('/requests');
}

// search by name
export function searchUsers(text: string)
{
  return request<SearchResult[]>(`/search?q=${encodeURIComponent(text)}`);
}

// send a request
export function sendRequest(userId: number)
{
  return changeStatus(`/${userId}/request`, 'POST');
}

// accept a request
export function acceptRequest(userId: number)
{
  return changeStatus(`/${userId}/accept`, 'POST');
}

// reject a request
export function rejectRequest(userId: number)
{
  return changeStatus(`/${userId}/reject`, 'POST');
}

// cancel my request
export function cancelRequest(userId: number)
{
  return changeStatus(`/${userId}/request`, 'DELETE');
}

// remove a friend
export function removeFriend(userId: number)
{
  return changeStatus(`/${userId}`, 'DELETE');
}
