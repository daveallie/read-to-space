'use client';

import { useSyncExternalStore } from 'react';

export const PHONE_QUERY = '(max-width: 720px)';

const subscribe = (fn: () => void) => {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener('change', fn);
  return () => mq.removeEventListener('change', fn);
};

export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}
