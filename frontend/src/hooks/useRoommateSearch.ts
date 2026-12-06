import { useEffect, useState } from 'react';
import { fetchRoommates } from '../api/roommates';
import type { Roommate } from '../types/roommate';

const MAX_BUDGET = 1000000;
const MAX_CITY_LENGTH = 80;

interface RoommateSearch {
  enabled: boolean;
  city: string;
  budget: string;
  gender: string;
}

export function useRoommateSearch({ enabled, city, budget, gender }: RoommateSearch) {
  const [rooms, setRooms] = useState<Roommate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const controller = new AbortController();

    const budgetNumber = Math.floor(Number(budget));
    let maxBudget: number | undefined;
    if (budgetNumber > 0) {
      maxBudget = Math.min(budgetNumber, MAX_BUDGET);
    }

    const timeoutId = setTimeout(async () => {
      setIsLoading(true);
      try {
        const data = await fetchRoommates(
          {
            city: city.slice(0, MAX_CITY_LENGTH),
            maxBudget,
            gender: gender === 'male' || gender === 'female' ? gender : undefined,
          },
          controller.signal,
        );
        setRooms(data);
        setHasError(false);
      } catch {
        if (controller.signal.aborted) return;
        setRooms([]);
        setHasError(true);
      }
      setIsLoading(false);
    }, 300);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [enabled, city, budget, gender, reloadCount]);

  const reload = () => setReloadCount((count) => count + 1);

  return { rooms, isLoading, hasError, reload };
}
