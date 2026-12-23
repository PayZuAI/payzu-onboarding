import { act, render, screen } from '@testing-library/react-native';
import { StrictMode } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import type { FaceVerificationEvent } from '../src/face-verification';
import { FaceVerificationView } from '../src/FaceVerificationView';
import { fakeAppState } from './support/app-state';

const LINK = 'https://conta.loja.exemplo/embed/tok_1?h=app&s=assinatura';
const CANCEL = 'https://conta.loja.exemplo/api/journey/face-authentications/tok_1/actions/cancel';

let app: ReturnType<typeof fakeAppState>;
let fetchApi: jest.Mock;
beforeEach(() => {
  app = fakeAppState();
  fetchApi = jest.fn(async () => ({ ok: true }));
  globalThis.fetch = fetchApi as unknown as typeof fetch;
});
afterEach(() => jest.restoreAllMocks());

const webView = () => screen.getByTestId('webview');
const deliver = (event: Record<string, unknown>) => {
  const { injectedJavaScriptBeforeContentLoaded: script, onMessage } = webView().props;
  const nonce = /nonce:"([0-9a-f]+)"/.exec(script)?.[1];
  const data = JSON.stringify({ source: 'payzu-onboarding', version: 1, nonce, proposalId: null, ...event });
  return act(() => onMessage({ nativeEvent: { data } }));
};
const canceledAt = () => fetchApi.mock.calls.map(([url, init]) => `${init.method} ${url}`);

const draw = async (props: Partial<Parameters<typeof FaceVerificationView>[0]> = {}) => {
  const events: FaceVerificationEvent[] = [];
  const view = await render(
    <FaceVerificationView url={LINK} verificationId="face_1" onEvent={(event) => events.push(event)} {...props} />,
  );
  return { events, view };
};

describe('FaceVerificationView', () => {
  it('abre o link no domínio do cliente, sem guardar nada depois da tentativa', async () => {
    await draw();
    const { source, incognito, cacheEnabled, onShouldStartLoadWithRequest } = webView().props;
    expect(source).toEqual({ uri: LINK });
    expect([incognito, cacheEnabled]).toEqual([true, false]);
    expect(onShouldStartLoadWithRequest({ url: 'https://conta.loja.exemplo/embed/tok_1', isTopFrame: true })).toBe(
      true,
    );
  });

  it('entrega só os eventos da facial e nada depois do encerramento', async () => {
    const { events } = await draw();
    await deliver({ type: 'ready' });
    await deliver({ type: 'submitted' });
    await deliver({ type: 'external-link', url: 'https://ajuda.exemplo' });
    await deliver({ type: 'error', code: 'capture_load_timeout' });
    const { onMessage } = webView().props;
    await deliver({ type: 'closed', reason: 'completed' });
    expect(screen.queryByTestId('webview')).toBeNull();
    await act(() => onMessage({ nativeEvent: { data: '{}' } }));
    await act(() => app.move('background'));
    expect(events).toEqual([
      { type: 'ready', verificationId: 'face_1' },
      { type: 'external-link', url: 'https://ajuda.exemplo', verificationId: 'face_1' },
      { type: 'error', code: 'capture_load_timeout', verificationId: 'face_1' },
      { type: 'closed', reason: 'completed', verificationId: 'face_1' },
    ]);
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it('segundo plano encerra uma vez e cancela na origem do link; um alerta do sistema não encerra', async () => {
    const { events } = await draw();
    await act(() => app.move('inactive'));
    expect(webView()).toBeTruthy();
    await act(() => app.move('background'));
    await act(() => app.move('background'));
    expect(screen.queryByTestId('webview')).toBeNull();
    expect(events).toEqual([{ type: 'closed', reason: 'canceled', verificationId: 'face_1' }]);
    expect(canceledAt()).toEqual([`POST ${CANCEL}`]);
  });

  it('no Android, a pausa do pedido de câmera não encerra; com a câmera concedida, sair encerra', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const check = jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    const { events } = await draw();
    await act(() => app.move('background'));
    expect(events).toEqual([]);
    expect(webView()).toBeTruthy();
    check.mockResolvedValue(true);
    await act(() => app.move('background'));
    expect(events).toEqual([{ type: 'closed', reason: 'canceled', verificationId: 'face_1' }]);
  });

  it('sair da tela cancela a tentativa aberta; em Strict Mode, só quando sai de verdade', async () => {
    const view = await render(
      <StrictMode>
        <FaceVerificationView url={LINK} />
      </StrictMode>,
    );
    await act(async () => undefined);
    expect(fetchApi).not.toHaveBeenCalled();
    await view.unmount();
    await act(async () => undefined);
    expect(canceledAt()).toEqual([`POST ${CANCEL}`]);
    expect(app.listeners.size).toBe(0);
  });

  it('depois de um erro da página, sair da tela ou ir para segundo plano não cancela', async () => {
    const { view } = await draw();
    await deliver({ type: 'error', code: 'unavailable' });
    await view.unmount();
    await act(async () => undefined);
    const { events } = await draw();
    await deliver({ type: 'error', code: 'unavailable' });
    await act(() => app.move('background'));
    expect(events.at(-1)).toEqual({ type: 'closed', reason: 'canceled', verificationId: 'face_1' });
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it('o retorno ao app encerra sem cancelar', async () => {
    const onReturn = jest.fn();
    const { view } = await draw({ url: `${LINK}&ret=${encodeURIComponent('loja://face')}`, onReturn });
    const start = webView().props.onShouldStartLoadWithRequest;
    await act(() => start({ url: 'loja://face?status=COMPLETED', isTopFrame: true }));
    expect(onReturn).toHaveBeenCalledWith({ proposalId: null, status: 'COMPLETED' });
    await view.unmount();
    await act(async () => undefined);
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it('erro de carga fala da verificação facial', async () => {
    await draw();
    await act(() => webView().props.onHttpError({ nativeEvent: { statusCode: 500, url: LINK } }));
    expect(screen.getByText('Não foi possível carregar a verificação facial.')).toBeTruthy();
  });
});
