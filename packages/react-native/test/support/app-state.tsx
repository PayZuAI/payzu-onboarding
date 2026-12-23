// The app's state as the tests drive it: every listener a component added hears what `move` says.
import { AppState, type AppStateStatus } from 'react-native';

export const fakeAppState = () => {
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const heard = listener as (state: AppStateStatus) => void;
    listeners.add(heard);
    return { remove: () => listeners.delete(heard) } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  return {
    listeners,
    move: async (state: AppStateStatus): Promise<void> => {
      listeners.forEach((listener) => listener(state));
      // The permission check answers in a later turn.
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
};
