import { useEffect } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { useLatest } from './use-latest.js';

// Android reports every pause as `background`, the camera dialog the capture itself opens included. Without the camera
// there is no capture under way, so the pause only counts once it was granted.
const hasLeft = async (): Promise<boolean> =>
  Platform.OS !== 'android' || PermissionsAndroid.check('android.permission.CAMERA');

// Runs when the app goes to the background. iOS tells a system alert apart, as `inactive`, which is not leaving.
export const useAppBackground = (onBackground: () => void): void => {
  const handler = useLatest(onBackground);
  useEffect(() => {
    const active = { current: true };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'background') return;
      // What was open when the pause began. A link that reaches the open app pauses it for an instant, and the attempt it
      // starts while the check runs was not left.
      const onLeave = handler.current;
      hasLeft().then(
        (left) => {
          if (active.current && left) onLeave();
        },
        () => undefined,
      );
    });
    return () => {
      active.current = false;
      subscription.remove();
    };
  }, [handler]);
};
