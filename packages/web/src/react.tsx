import { useEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import { mount, type AccountOpeningEvent, type AccountOpeningFrame as MountedFrame } from './index.js';

export interface AccountOpeningFrameProps {
  // The `embedUrl` the API gave your backend.
  url: string;
  onEvent?: (event: AccountOpeningEvent) => void;
  title?: string;
  className?: string;
  style?: CSSProperties;
}

// The journey as a React element. The wrapper fills its parent; the iframe fills the wrapper. Only a new URL
// remounts the frame: a title change reaches the existing iframe, never the customer's session.
export const AccountOpeningFrame = (props: AccountOpeningFrameProps): ReactElement => {
  const container = useRef<HTMLDivElement>(null);
  const frame = useRef<MountedFrame | null>(null);
  const handler = useRef(props.onEvent);
  useEffect(() => {
    handler.current = props.onEvent;
  });
  useEffect(() => {
    if (!container.current) return undefined;
    frame.current = mount({
      container: container.current,
      url: props.url,
      onEvent: (event) => handler.current?.(event),
    });
    return () => {
      frame.current?.unmount();
      frame.current = null;
    };
  }, [props.url]);
  useEffect(() => {
    const iframe = frame.current?.iframe;
    if (!iframe || !props.title) return undefined;
    const initialTitle = iframe.title;
    iframe.setAttribute('title', props.title);
    return () => {
      iframe.setAttribute('title', initialTitle);
    };
  }, [props.title, props.url]);
  return <div ref={container} className={props.className} style={{ width: '100%', height: '100%', ...props.style }} />;
};
