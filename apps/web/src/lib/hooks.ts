import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from './api';
import type { Template } from './types';

export function useTemplates(includeArchived = false) {
  return useQuery({
    queryKey: ['templates', includeArchived],
    queryFn: () => api<Template[]>(`/v1/templates?archived=${includeArchived}`),
  });
}

export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
