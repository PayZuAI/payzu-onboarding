// The WebView as the tests see it: a host view that keeps every prop, so a test can call the handlers the way the
// native side would (`props.onError(...)`), and a ref with the methods the view uses.
import { forwardRef, useImperativeHandle } from 'react';
import { View } from 'react-native';

export const WebView = forwardRef<{ reload: () => void }, Record<string, unknown>>((props, ref) => {
  useImperativeHandle(ref, () => ({ reload: () => undefined }), []);
  return <View testID="webview" {...props} />;
});

WebView.displayName = 'WebView';

export default WebView;
