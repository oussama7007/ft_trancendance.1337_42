import { useEffect, useState } from 'react';
import { ApiError } from '../api/apiError';
import { useChat } from '../context/chatContextValue';
import * as friendService from '../services/friendService';
import type { Friend, FriendRequests, FriendshipStatus } from '../services/friendService';

type Action = (userId: number) => Promise<FriendshipStatus>;

// loads my friends and requests
export function useFriends()
{
  const [friends, setFriends] = useState<Friend[]>([]);
  const [requests, setRequests] = useState<FriendRequests>({ incoming: [], outgoing: [] });
  // 'blocked': refused because one of us blocked the other in the chat
  const [failed, setFailed] = useState<false | 'error' | 'blocked'>(false);
  const [refresh, setRefresh] = useState(0);
  const { socket } = useChat();

  useEffect(() =>
{
    let ignore = false;

    Promise.all([friendService.getFriends(), friendService.getRequests()])
      .then(([friendList, requestList]) => {
        if (!ignore)
		{
          setFriends(friendList);
          setRequests(requestList);
        }
      })
      .catch(() => {
        if (!ignore) setFailed('error');
      });

    return () => {
      ignore = true;
    };
  }, [refresh]);

  useEffect(() =>
  {
    if (!socket)
      return;

    // reloads when the other person sends accepts or removes
    function onChange()
    {
      setRefresh((count) => count + 1);
    }

    // turns the dot of one friend on or off
    function onPresence(data: { userId: number; online: boolean })
    {
      setFriends((list) => list.map((friend) =>
        friend.user.id === data.userId ? { ...friend, online: data.online } : friend));
    }

    socket.on('connect', onChange);
    socket.on('friendsChanged', onChange);
    socket.on('friendPresence', onPresence);
    return () =>
    {
      socket.off('connect', onChange);
      socket.off('friendsChanged', onChange);
      socket.off('friendPresence', onPresence);
    };
  }, [socket]);

  // runs an action then reloads the lists
  async function run(action: Action, userId: number)
  {
    setFailed(false);
    try
	{
      return await action(userId);
    }
	catch (error)
	{
      setFailed(error instanceof ApiError && error.status === 403 ? 'blocked' : 'error');
      return null;
    }
	finally
	{
      setRefresh((count) => count + 1);
    }
  }

  return {
    friends,
    requests,
    failed,
    sendRequest: (userId: number) => run(friendService.sendRequest, userId),
    acceptRequest: (userId: number) => run(friendService.acceptRequest, userId),
    rejectRequest: (userId: number) => run(friendService.rejectRequest, userId),
    cancelRequest: (userId: number) => run(friendService.cancelRequest, userId),
    removeFriend: (userId: number) => run(friendService.removeFriend, userId),
  };
}
