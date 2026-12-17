import { mount, requestMotionPermission } from '@payzu/onboarding-web';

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

form.addEventListener('submit', async (submit) => {
  submit.preventDefault();
  const submission = (state.submission += 1);
  const url = new FormData(form).get('embed');
  state.current?.unmount();
  state.current = null;
  events.replaceChildren();
  frame.hidden = false;
  await requestMotionPermission();
  if (submission !== state.submission) return;
  try {
    state.current = mount({
      container: frame,
      url: String(url),
      onEvent: (event) => {
        log(event);
        frame.classList.toggle('full', event.type === 'step' && event.viewport === 'full');
      },
    });
  } catch (error) {
    log({ type: 'mount-error', message: error instanceof Error ? error.message : String(error) });
    frame.hidden = true;
  }
});
