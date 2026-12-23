import { useEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import {
  mount,
  mountFaceVerification,
  type AccountOpeningEvent,
  type AccountOpeningFrame as MountedFrame,
  type FaceVerificationEvent,
} from './index.js';

interface FrameProps<Event> {
  // The link the API gave your backend: `embedUrl` of the proposal, `capture_url` of the face authentication.
  url: string;
  onEvent?: (event: Event) => void;
  title?: string;
  className?: string;
  style?: CSSProperties;
}

export type AccountOpeningFrameProps = FrameProps<AccountOpeningEvent>;

export interface FaceVerificationFrameProps extends FrameProps<FaceVerificationEvent> {
  // The `id` your backend got with the link; every event carries it.
  verificationId?: string;
}

interface EmbeddedFrameProps<Event> extends FrameProps<Event> {
  mountFrame: (options: { container: HTMLElement; url: string; onEvent: (event: Event) => void }) => MountedFrame;
}

// The wrapper fills its parent; the iframe fills the wrapper. Only a new URL remounts the frame: a title change
// reaches the existing iframe, never the customer's session.
const EmbeddedFrame = <Event,>({ mountFrame, ...props }: EmbeddedFrameProps<Event>): ReactElement => {
  const container = useRef<HTMLDivElement>(null);
  const frame = useRef<MountedFrame | null>(null);
  const handler = useRef(props.onEvent);
  useEffect(() => {
    handler.current = props.onEvent;
  });
  useEffect(() => {
    if (!container.current) return undefined;
    frame.current = mountFrame({
      container: container.current,
      url: props.url,
      onEvent: (event) => handler.current?.(event),
    });
    return () => {
      frame.current?.unmount();
      frame.current = null;
    };
  }, [mountFrame, props.url]);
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

// The journey as a React element.
export const AccountOpeningFrame = (props: AccountOpeningFrameProps): ReactElement => (
  <EmbeddedFrame mountFrame={mount} {...props} />
);

// The face verification as a React element. Take it off the screen at `closed`.
export const FaceVerificationFrame = (props: FaceVerificationFrameProps): ReactElement => {
  const { onEvent, verificationId = null, ...frame } = props;
  return (
    <EmbeddedFrame
      mountFrame={mountFaceVerification}
      {...frame}
      onEvent={(event) => onEvent?.({ ...event, verificationId })}
    />
  );
};
