import { useEffect, useRef, type RefObject } from 'react';

// The newest value of a prop, readable from a handler created once: the ref is written after each render, never
// during it, so a stable callback always sees the latest handler the app passed.
export const useLatest = <T>(value: T): RefObject<T> => {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
};
