import { mount, mountFaceVerification, requestMotionPermission } from '@payzu/onboarding-web';

const form = document.querySelector('#open');
const frame = document.querySelector('#frame');
const events = document.querySelector('#events');
// Only the latest submission mounts: an earlier one still waiting for the motion permission is dropped.
const state = { current: null, submission: 0 };

const log = (event) => {
  const item = document.createElement('li');
  item.textContent = JSON.stringify(event);
  events.prepend(item);
};

const openAccount = (url) =>
  mount({
    container: frame,
    url,
    onEvent: (event) => {
      log(event);
      frame.classList.toggle('full', event.type === 'step' && event.viewport === 'full');
    },
  });

// `closed` says the capture ended, never that it was approved: the result is the backend's to read.
const openFace = (url) => {
  const mounted = mountFaceVerification({
    container: frame,
    url,
    onEvent: (event) => {
      log(event);
      if (event.type !== 'closed') return;
      mounted.unmount();
      frame.hidden = true;
    },
  });
  return mounted;
};

form.addEventListener('submit', async (submit) => {
  submit.preventDefault();
  const submission = (state.submission += 1);
  const url = String(new FormData(form).get('embed'));
  const isFace = submit.submitter?.value === 'face';
  state.current?.unmount();
  state.current = null;
  events.replaceChildren();
  frame.classList.remove('full');
  frame.hidden = false;
  await requestMotionPermission();
  if (submission !== state.submission) return;
  try {
    state.current = isFace ? openFace(url) : openAccount(url);
  } catch (error) {
    log({ type: 'mount-error', message: error instanceof Error ? error.message : String(error) });
    frame.hidden = true;
  }
});
