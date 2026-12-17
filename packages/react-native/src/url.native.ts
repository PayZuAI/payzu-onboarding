// Metro selects this module on iOS and Android. Older native URL implementations do not
// parse pathname, searchParams or custom schemes consistently. Keep the app's globals intact.
export { URL } from 'react-native-url-polyfill';
