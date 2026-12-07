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

interface SearchResult {
  key: string;
  rooms: Roommate[];
  hasError: boolean;
}

export function useRoommateSearch({ enabled, city, budget, gender }: RoommateSearch) {
  const [result, setResult] = useState<SearchResult>({ key: '', rooms: [], hasError: false });
  const [reloadCount, setReloadCount] = useState(0);
  const searchKey = JSON.stringify([city, budget, gender, reloadCount]);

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
      try {
        const data = await fetchRoommates(
          {
            city: city.slice(0, MAX_CITY_LENGTH),
            maxBudget,
            gender: gender === 'male' || gender === 'female' ? gender : undefined,
          },
          controller.signal,
        );
        setResult({ key: searchKey, rooms: data, hasError: false });
      } catch {
        if (controller.signal.aborted) return;
        setResult({ key: searchKey, rooms: [], hasError: true });
      }
    }, 300);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [enabled, city, budget, gender, searchKey]);

  const reload = () => setReloadCount((count) => count + 1);

  return { rooms: result.rooms, isLoading: result.key !== searchKey, hasError: result.hasError, reload };
}
